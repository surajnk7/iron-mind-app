# Iron Mind: domain engine (Phase 2)

`src/domain/` is pure TypeScript with no React, no storage and no clock reads. UI and storage import from `@/domain` only.

```ts
const ev = evaluate(log, localDateKey(new Date()));   // the only clock-dependent call is made by the CALLER
ev.streak.current / ev.streak.best / ev.challenge / ev.milestones / ev.days / ev.recovery ...
```

`evaluate(log, today)` re-derives **everything** from the day-by-day log on every call. There are no stored counters, so a streak can never drift from the history, and an imported backup is judged by exactly the same rules as live data. Dates are `YYYY-MM-DD` keys; date arithmetic runs in UTC on those keys, so DST changes cannot shift a day.

## Locked rules (spec section 3 + accepted defaults + Q2)

| Topic | Rule |
|---|---|
| Daily success | ticked habits >= `max(2, ceil(50% of that day's habits))`. 4 -> 2, 6 -> 3, 8 -> 4, 5 -> 3. |
| Streak | +1 the moment the requirement is met. Un-ticking before midnight can undo it (derived). Fewer than 2 habits can never succeed, so a 2-habit minimum is enforced everywhere habits change (see Confirmed rules). |
| Break | A past day below requirement resets the streak to 0. Best streak is kept. |
| Restore | Yesterday only (24 h window), 1 per calendar month, reason required. Adds nothing to streak, totals or perfect days. Owes a weekend compensation session (next Sat/Sun, never penalised). |
| At risk | Yesterday missed, streak > 0, restore still free: the streak is **held** until today ends. Today's success is parked and joins only if restored (`ifRestored` / `ifNotRestored` tell the UI both outcomes). If this month's restore is already used the streak breaks at once (`recovery.canRestore = false`). |
| Pause | One planned day off, created the day before, 1 per calendar month (charged to the month it was created). Neutral: nothing breaks, nothing advances; ticks on it earn no credit. |
| Milestones | Streak days 7 / 30 / 50 / 100 / 200 / 365 / 1000, each earned once and kept after a reset. |
| Challenges | Tiers of ONE streak: 100 -> 200 -> 365 -> 1000. While active, progress = current streak (finish 100, next task -> **101/200**). A broken streak reads **0/200** on the same tier. "Later" leaves none active; starting later credits the streak already built. |
| Heat (calendar) | `ceil(4 x ticked / habits)` clamped 1-4, relative to that day's habit count; 0 when nothing ticked. |
| Perfect day | Every habit that counted that day was ticked (needs >= 2 habits). |

## Defensive by design
Imported or hand-edited data is never trusted blindly. The engine only honours records that match the rules (restore used exactly the day after the missed day; pause created the day before; one per month; no pause or restore stamped after `today`; unknown habit ids; invalid dates) and reports how many it ignored in `ev.diagnostics`, so corrupt data is visible, never silent.

## Habit dates
A habit counts on day `d` when `createdOn <= d < archivedOn`. History is never rewritten. In Phase 9 the store sets these to **tomorrow** when a habit is added or archived after today's progress, so today's earned success cannot be changed retroactively.

## Confirmed rules (user-approved at the Phase 2 gate)
1. **Paused days earn no credit.** Habit ticks on a paused day never count toward streak, totals, perfect days or calendar heat (`level` 0, `perfect` false). The day stays neutral and never breaks the streak. The store also refuses to record ticks on a paused day (`paused-today`).
2. **One pause per calendar month, charged to the month it is CREATED** (created Jan 31 for Feb 1 = January's pause).
3. **Restore compensation** can be completed on **any later Saturday or Sunday**, with no deadline and no penalty. It stays **pending** (`pending: true`, status upcoming / due / overdue) until completed and never affects the streak.
4. **At least 2 active habits, always.** Enforced in onboarding (`min-habits`), when removing a habit (checked against tomorrow's list, counting habits that start tomorrow), in backup import (rejected if today or tomorrow has fewer than 2), and reported by the engine (`diagnostics.daysBelowMinHabits`) for imported history.
5. **Habit additions and removals take effect tomorrow.** `addHabit` always sets `createdOn` = tomorrow; `removeHabit` sets `archivedOn` = tomorrow (a not-yet-started habit is simply dropped; a removal can be undone the same day). Today's habit list, requirement, success and progress never change after the day has started. The only exception is onboarding, where habits start on the start date because no day has begun. Renaming or changing an icon is cosmetic and immediate.

## Tests (`npm test`, `npm run test:tz`)
- `scenarios.test.ts`: spec sections 3.2-3.10 as a scenario table plus robustness and regressions.
- `habits.test.ts`: habit-change rules, frozen-today, paused-day credit, compensation.
- `properties.test.ts`: an **independent oracle** (a differently shaped restatement of the rules) must agree with `evaluate()` on 400 seeded random logs; structural invariants; "future never affects the past"; immutability; garbage-input fuzz; static purity scan (no `Date.now` / `new Date()` / `Math.random`).
- `test:tz` runs the whole domain suite under 7 timezones (UTC, New York, Kolkata, Auckland, London, Kiritimati, Sao Paulo).
- Mutation check: 7 deliberately injected engine bugs were each caught by the suite.
