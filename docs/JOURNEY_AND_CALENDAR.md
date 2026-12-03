# Phase 7 — Journey and Calendar

Source: spec 3.8 (calendar), 3.9 (journey), 3.10 (perfect day), 5.13/5.14 (flows), 7.x (contribution calendar,
"My consistency story"); reference pages "Journey" and "Calendar".

## Screens
**`/journey` — Journey (tab)**
- **Stats:** Current Streak, Best Streak, Perfect Days, Total Completed Days.
- **Contribution Calendar:** GitHub-style squares, one row per week, Sunday first, month navigation
  (from the month you started to this month). Select a square to open that day's details.
  "Open full calendar" goes to the Calendar screen.
- **Milestone Timeline:** all seven milestones (7, 30, 50, 100, 200, 365, 1000) with the spec's titles; earned ones
  are checked and announce their date, the rest show a lock. The row scrolls sideways.
- **Current Challenge:** progress ring; opens the challenge detail (or the Challenges list when none is active).

**`/journey/calendar` — Calendar**
- Month of round day cells coloured by heat level, a legend (Less → More, Paused, Restored), today ringed,
  the selected day outlined.
- **Day detail** (today by default): date, weekday, "3 / 4 Completed", every habit with ✓ / ✕, and the
  restore and pause notes.
- **Your Progress** stats and the Current Challenge banner.
- Reached from Journey ("Open full calendar") and from the Home "Calendar" shortcut (which used to point at Journey).

## What a selected day shows (spec 3.8 / 5.14)
| Item | How |
|---|---|
| Completed habits | ✓ on each habit ticked that day |
| Missed habits | ✕ on each habit not ticked on a finished day. **Today's** unticked habits read "Not yet", not "Missed" |
| Restore usage | On the rescued day: "Restored on …(reason)" plus the weekend session status (still to do / done on …). On the day a restore was used: "Restore used on this day for …" |
| Pause usage | "Planned pause (reason)"; habits show "–" because ticks on a paused day never count |
| Streak on hold | The missed day while a restore is still possible says so |
Days before the start date or in the future cannot be selected. A day with no record says "Nothing recorded for this day."

## Rules
- **Heat level** is the engine's (decision Q13): 0 = none (white), then 1–4 relative to that day's habit count, so for four
  habits it is exactly the spec's 0/1/2/3/4 ticks. A paused day is never coloured by ticks.
- **Perfect Days** = every habit that day, never on a paused day; **Total Completed Days** = days that met the daily
  requirement; **Best Streak** is permanent. All derived from the day log, nothing stored.
- Colour is never the only signal: every cell has a spoken label ("Friday October 9, 4 of 4 habits, done"),
  paused days have a dashed outline and restored days a gold dot.
- Stat cards stack to one column below 360px so nothing wraps awkwardly.

## Code map
`src/features/journey/`: `model.ts` (months, grid, day detail, journey stats; pure) · `day-detail.tsx` ·
`calendar-parts.tsx` (month nav, round grid, contribution grid, legend) · `journey-screen.tsx` · `calendar-screen.tsx`.

## Decisions to confirm
1. The reference has two calendar visuals (Journey's squares, Calendar's circles). Both are built, sharing one model;
   the spec's "Journey → select date → day details" is the squares opening a bottom sheet.
2. The reference's chevrons on the four Journey stat cards and its top-right icons are left out: no destination is
   defined for them.
3. Milestone captions use the spec's titles (Week Warrior, …) rather than the reference's "Small steps", "Legendary".
4. Paused and restored markers (dashed outline, gold dot) and the legend are additions so the two statuses are visible.
5. Journey squares are small, as in the reference; the Calendar screen's round cells and the sheet are the comfortable
   touch targets.
