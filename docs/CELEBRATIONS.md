# Phase 5 — Celebrations, milestones, Day Complete

Source: spec 3.4 (challenge completion), 3.5 (milestones), 3.11 (Day Complete), 4 (milestone content),
5.6/5.7/5.9 (flows), 7.14 (animation system); reference pages Day 7 / 30 / 50 / 100 / Day Complete.

## What is celebrated, and when
| Moment | Trigger | Screen |
|---|---|---|
| **Day Complete** | Today flips to a perfect day (every active habit ticked) while the app is open | Flame, "Day Complete!", current streak, Continue |
| **Milestone** (7, 30, 50, 100, 200, 365, 1000) | The day the streak first reaches it | `DAY N`, subtitle, spec message, stats, badge, checkpoints, Continue Journey / Share |
| **Challenge completed** (100, 200, 365, 1000) | The day the active challenge's length is reached | Trophy, `DAY N · Challenge Completed`, 3 stats, full bar, **Start next challenge** / Later |

Tiers 100/200/365/1000 are also milestones, so a day that earns both shows **one** combined screen.
If several things happen at once the order is Day Complete first, then the milestone (biggest moment last).

## Rules
- **Immediate.** The milestone screen appears the moment the tick that earns it is saved.
- **Seen state is permanent.** Dismissing (Continue / Later / Esc) writes `celebrations.milestonesSeen` /
  `challengesSeen`. A milestone is earned once ever (engine rule), so it is never repeated after a break.
- **Not lost.** Until dismissed it re-appears after a reload (e.g. the app was closed mid-celebration).
- **Not replayed.** Only items earned *today* are celebrated. Older unseen ones (after a backup import, say)
  stay quiet and belong on Journey (Phase 7).
- **Day Complete is event-driven,** not derived: opening the app on an already-perfect day is silent, and
  un-ticking then re-ticking the same day does not repeat it. Nothing about it is stored.
- **Challenge continuity (Q2).** "Start 200 Day Challenge" does not reset anything: the streak stays 100 and the
  Home gauge reads `100 / 200`. "Later" leaves the offer on Home ("Start the 200 Day Challenge").
- **Esc / Later** both mean "not now": nothing is started.

## Content
Titles/messages are the spec's Section 4. Subtitles for Days 7/30/50 are from the reference ("One Week Complete",
"One Month Complete", "Halfway There"); challenge screens say "Challenge Completed"; Days 100+ without a
challenge use the achievement title.

## Animation (spec 7.14)
Framer Motion (`LazyMotion` + `domAnimation`, loaded only when there is something to celebrate):
confetti, spring-in hero, staged fade-up. Animated only for Day Complete, Days 7/30/50/100 and any challenge
completion; Days 200/365/1000 *without* a challenge get the screen and badge but no confetti.
`prefers-reduced-motion` removes the confetti and the movement.

## Accessibility
Native `<dialog>` (focus trapped, background inert, Esc = Continue), named by its heading, primary action
focused on open, no horizontal overflow at 320px, content scrolls on short screens.

## Code map
`src/features/celebrations/`: `content.ts` (copy) · `queue.ts` (what to celebrate) · `view-model.ts` (what each
screen shows) · `celebration-host.tsx` (state, order, persistence) · `celebration-screen.tsx` + `celebration-parts.tsx`
+ `confetti.tsx` (UI). Mounted once, inside Home.

## Decisions to confirm
1. **Badge ribbon text** for Day 7 and Day 30 was "Week 1 Warrior" / "Disciplined Builder" in the reference art.
   The spec's titles are "Week Warrior" / "Momentum Builder", so the badge SVGs now say that.
2. **Share Achievement** (in the reference, not in the spec text): shares a short text line through the device
   share sheet, or copies it. No link, no account, nothing leaves the device unless the user shares it.
3. **Day 30 checkpoints** read Day 1 · 10 · 20 · 30 (the reference art shows 1 · 3 · 5 · 30, which looks like a typo).
4. **Day Complete and a milestone on the same tick** show one after the other (Day Complete first).
5. Screens for 200/365/1000 have no reference art; they reuse the same layout with the approved badges.
6. The reference's "View Journey" button on the Day 100 screen is "Later" here (spec 5.9); Journey arrives in Phase 7.
