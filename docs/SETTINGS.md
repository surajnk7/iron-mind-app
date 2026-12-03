# Settings and habit management (Phase 9)

Source: spec 5.15 (Settings: Notifications, Weather, Profile, Habit Management), 3.1 (habits), 3.2 (daily requirement), 10.9 (`ironmind_settings`); reference page 14 for the look.

## Structure (Home → Screen → Detail, never deeper)

`/settings` is a list. Each row opens one screen, with a "‹ Settings" back link (a real link, so it works with no history).

| Row | Route | What it does |
| --- | --- | --- |
| Profile | `/settings/profile` | Change the display name. The start date, streak and history are untouched. |
| Notifications | `/settings/notifications` | Reminders on/off. Turning on asks the browser for permission; blocked or unsupported browsers keep it off and say why. |
| Habits | `/settings/habits` | Add, rename and remove habits. |
| Location & Weather | `/settings/location` | The place behind the Home weather line (the Home "Location" shortcut opens this). |
| Recovery Tools | `/settings/recovery` | Restore and Pause quotas and entry points, weekend sessions (Phase 8). Sub-line reads "Restore: 1/1 · Pause: 1/1" as in the reference. |
| Backup & Restore | `/settings/backup` | Export, restore, undo, erase (Phase 3). |

Before onboarding the list shows only Backup & Restore (so a backup can be restored on a fresh install). The other screens show "Finish setting up" with a link to onboarding.

## Habit rules (enforced in `src/storage/mutations.ts` + `src/domain/habits.ts`; the screen only displays them)

- Adds and removals take effect **tomorrow**. A new habit is tagged "Starts tomorrow"; a removed one "Ends after today" with **Undo** until midnight. Today's list and progress never change mid-day.
- **At least 2 active habits**, always: Remove is disabled when tomorrow would have fewer than 2.
- Names: trimmed, up to 40 characters, unique among live habits (case-insensitive).
- Renaming or changing the icon applies at once and keeps all history (habits are stored by id).
- The summary card shows the daily requirement: `max(2, ceil(50% of habits))`, today and (when different) from tomorrow.
- Removed habits stay in the Journey history.

## Code

- `habit-model.ts` (pure, tested): `buildHabitManagement`.
- `habit-settings.tsx`, `profile-settings.tsx`, `notification-settings.tsx`, `settings-hub.tsx`, `settings-row.tsx`, `require-profile.tsx`.
- New: `renameUser` mutation (+ store action), `Switch`, `IconPicker` (shared with onboarding), `SubHeader`.

## Decisions

1. The list follows the spec (Profile, Notifications, Weather, Habit Management) plus Recovery Tools and Backup & Restore. The reference also shows Account, App Appearance, Help & Support and About; the spec defines nothing for them, so they are not built.
2. Account and Profile are one screen ("Profile"), since the app has no accounts.
3. Notifications saves the preference and permission now; actually delivering reminders is Phase 11 (PWA). The screen lists the four reminder kinds from spec 11.2 without quoting wording, because the spec has two versions of the evening line.
4. The profile picture in the reference is an initial in a blue circle (no photo upload in the spec).
