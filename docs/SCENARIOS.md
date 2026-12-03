# Scenario table (domain engine)

Generated from `src/domain/scenarios.test.ts`.
**85/85 scenarios pass.**


## 3.2 daily completion

| Scenario | Result |
|---|---|
| 4 habits: ticking 2 meets the requirement, ticking 1 does not | PASS |
| 6 habits need 3: one fewer is not enough, exactly enough succeeds | PASS |
| 8 habits need 4: one fewer is not enough, exactly enough succeeds | PASS |
| 5 habits need 3: one fewer is not enough, exactly enough succeeds | PASS |
| 3 habits need 2: one fewer is not enough, exactly enough succeeds | PASS |
| a habit added later changes the requirement only from that day on (snapshot rule, Q3) | PASS |
| an archived habit stops counting from archivedOn and its old ticks stay valid before that | PASS |
| un-ticking today recomputes the streak (Q4); the day before is untouched | PASS |

## 3.3 streak

| Scenario | Result |
|---|---|
| consecutive successful days: 4 days -> streak 4 (spec example) | PASS |
| an unfinished TODAY never breaks the streak | PASS |
| 48-day streak, a missed day, nothing since -> 0 (spec example) | PASS |
| the day after the miss, the streak is HELD at 48 (restore window), not already 0 | PASS |
| best streak is kept forever: 120 -> reset -> best still 120 (spec example) | PASS |
| a restart after a break counts from 1 and never lowers best | PASS |
| a long absence counts every skipped day as missed | PASS |
| a user who never ticks anything has no streak and no 'break' to report | PASS |
| before the start date nothing exists yet | PASS |
| days before the start date are never 'missed' | PASS |

## 3.4 challenges (decision Q2: cumulative, tiers of one streak)

| Scenario | Result |
|---|---|
| progress rises only on successful days: 3 days -> 3/100 (spec example) | PASS |
| a day below the requirement adds nothing | PASS |
| completing 100 days offers the 200 challenge (spec example) | PASS |
| 99 days is not complete yet | PASS |
| YOUR RULE: finish 100, start 200, next successful day reads 101 / 200 (never 0) | PASS |
| YOUR RULE: if the streak breaks, it resets to 0 / 200 on the SAME tier | PASS |
| breaking while on the first tier restarts it at 0 / 100 | PASS |
| 'Later': the streak keeps counting, and starting later credits what was built (Q12) | PASS |
| while on 'Later' nothing is active and no progress is shown | PASS |
| starting a tier the streak has already passed completes it at once and offers the next | PASS |
| all four tiers: 100 -> 200 -> 365 -> 1000 ends in 'all-complete' | PASS |
| tiers are sequential: a start for a locked tier is ignored | PASS |
| no challenge started yet: offers 100 and shows no progress | PASS |
| percent floors, so it never reads 100% before completion | PASS |

## 3.5 milestones (decision: earned once, by streak day)

| Scenario | Result |
|---|---|
| unlocks at 7, 30, 50, 100 on the day the streak reaches them | PASS |
| 6 days is not yet Day 7 | PASS |
| is reached the moment today's requirement is met (not at midnight) | PASS |
| is NOT earned again after a reset: the first date is kept, with one entry | PASS |
| a held (at-risk) streak does not earn new milestones | PASS |
| all seven reach their day: 7/30/50/100/200/365/1000 | PASS |

## 3.6 restore

| Scenario | Result |
|---|---|
| yesterday missed + streak > 0 -> 'at-risk': streak held, restore offered for today only | PASS |
| today's success while at risk is parked: it joins the streak only if restored | PASS |
| restoring preserves the streak and marks the missed day recovered | PASS |
| a restore never counts as a completed day or a perfect day, and never adds to the streak | PASS |
| preserves challenge progress (spec 3.6) | PASS |
| only YESTERDAY qualifies: the window closes at the end of today | PASS |
| a forged restore outside the 24h window is ignored and reported | PASS |
| covers ONE missed day: two misses in a row leave nothing to restore | PASS |
| nothing to rescue when there was no streak (a miss on a 0 streak is not 'at risk') | PASS |
| 1 restore per calendar month: a second miss the same month breaks at once | PASS |
| unused restores don't carry forward, and the quota resets in a new month | PASS |
| a restore used in January is not a February restore (month boundary both ways) | PASS |
| two stored restores in one month: only the first is honoured | PASS |
| a reason is required to build the record; the compensation lands on the next Sat/Sun | PASS |
| building a restore applies cleanly: feeding it back restores the streak | PASS |

## 3.7 pause

| Scenario | Result |
|---|---|
| streak 75 + a paused day -> next day still 75, challenge unchanged (spec example) | PASS |
| on the paused day itself: streak unchanged, nothing left to do | PASS |
| the streak resumes after the pause | PASS |
| ticking habits on a paused day does NOT advance the streak or progress (spec: 'does not increase') | PASS |
| a pause scheduled for tomorrow is visible as upcoming and doesn't touch today | PASS |
| a pause means yesterday is neutral, so there is no at-risk and no restore prompt | PASS |
| without the pause the same day would have been at risk (the pause is what saves it) | PASS |

## 3.7 pause > availability: 1 per month, tomorrow only

| Scenario | Result |
|---|---|
| available -> covers tomorrow | PASS |
| quota used this month -> blocked | PASS |
| already scheduled for tomorrow -> says so (clearer than 'quota used') | PASS |
| new month -> quota is fresh (does not carry forward) | PASS |
| a pause created Jan 31 for Feb 1 is charged to JANUARY | PASS |
| before the start date -> not started | PASS |
| a reason is required; the built record is tomorrow's pause | PASS |
| a built pause applies cleanly | PASS |
| a stored pause that doesn't cover 'tomorrow' is ignored and reported | PASS |

## 3.8 / 3.10 calendar and perfect days

| Scenario | Result |
|---|---|
| heat levels for 4 habits: 0,1,2,3,4 ticks -> levels 0..4 | PASS |
| heat is relative to the day's habit count (Q13): 8 habits | PASS |
| a perfect day = ALL habits ticked; counted once per day (spec 3.10) | PASS |
| a perfect day is perfect even with a custom habit count (6 of 6) | PASS |
| total completed days counts only requirement-met days | PASS |
| each day carries the counts the Day Detail view needs | PASS |

## robustness: corrupt, imported or odd data never crashes and is always reported

| Scenario | Result |
|---|---|
| rejects an invalid 'today' or start date loudly | PASS |
| merges two entries for the same day and ignores duplicate ids | PASS |
| counts and ignores invalid dates, future entries, pre-start entries and unknown habit ids | PASS |
| ignores habits with bad dates or duplicate ids | PASS |
| zero habits can never succeed (no free streak) | PASS |
| never mutates its input (deep-frozen log) | PASS |
| is deterministic: same input, same answer, structurally | PASS |
| stays fast over a decade of days | PASS |

## regression: records stamped in the future are ignored (found by the property tests)

| Scenario | Result |
|---|---|
| a restore dated after today does not consume this month's restore quota | PASS |
| a pause created after today is ignored and reported | PASS |
