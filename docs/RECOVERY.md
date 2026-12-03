# Restore, Pause and weekend sessions (Phase 8)

Source: spec sections on Restore Streak, Pause Challenge and Recovery Tools; reference pages 12 (Pause), 13 (Restore), 14 (Settings).

## Rules (all enforced by the domain engine and storage mutations, not by the UI)

| Rule | Behaviour |
| --- | --- |
| Restore window | Yesterday only. Open until local midnight (the end of 24 hours after the missed day). |
| Restore quota | 1 per calendar month, charged to the month it is used in. |
| Restore reason | Required: Family Event, Exam, Travel, Illness, Other. |
| Restore effect | The streak and challenge progress are held. The restored day is marked recovered and adds nothing. |
| Weekend session | Each restore owes one compensation session on any LATER Saturday or Sunday. No deadline, no penalty; it stays pending until done. Not completable on the day of the restore. |
| Pause | Schedules tomorrow only, 1 per calendar month (charged to the month it is created in), reason required. Paused days neither break nor add to the streak; ticks on them never count. |

## Where things live

- `/restore`, `/pause`: full-screen routes without the tab bar (`FocusScreen`). X and Cancel go back to the previous screen, or Home when there is none. Both are behind the onboarding gate.
- `src/features/recovery/model.ts`: pure view model (`buildRecoveryView`), clock helpers, copy for weekend sessions. Tested in `model.test.ts`.
- `src/features/recovery/restore-screen.tsx`, `pause-screen.tsx`, `reason-picker.tsx`, `use-now.ts`.
- `src/features/recovery/recovery-tools.tsx`: the Recovery Tools screen at `/settings/recovery` (`#recovery`): quotas like "Restore: 1/1  Pause: 1/1" (as in the reference), the Restore and Pause entry points, and the list of weekend sessions with a "Mark done" action.
- Home banner (`src/features/home/status-banner.tsx`): the at-risk banner has a "Restore streak" button; a "Weekend session today" banner (lowest priority) appears on a Saturday or Sunday when a session can be completed, with "Mark as done".

## Decisions

1. Time remaining counts down to local midnight and refreshes every 30 seconds. The clock is read only after mount (cacheComponents).
2. Pause can only be scheduled for tomorrow and has no cancel or undo, since the spec defines neither.
3. Completing a weekend session is an honour-system "mark done". The app cannot verify the work.
4. Recovery Tools is a Settings screen (`/settings/recovery`), reached from the Recovery Tools row on the Settings list (Phase 9).
5. Reason order follows the spec list, not the blurred reference.
