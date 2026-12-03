# Iron Mind: storage, rules enforcement, Backup & Restore (Phase 3)

## Layers
```
UI  ->  src/state (Zustand store)  ->  src/storage/mutations (pure rules)  ->  src/domain (engine)
                  |
                  +->  src/storage/repository (the ONLY code touching Local Storage)  <->  backup.ts
```
- **`mutations.ts`**: every way data changes, as pure `(data, today, ...) -> new data | typed refusal`. All confirmed rules live here, so no screen can bypass them: tick today only, never on a paused day, only habits active today; 2-habit minimum; habit changes start tomorrow; one pause / one restore per month; restore for yesterday only.
- **`state/store.ts`**: persist first, show second. If a save fails, the change is not applied and `saveError` explains why. Midnight rollover (timer + app-foreground refresh), cross-tab reload on the `storage` event.
- **`repository.ts`**: validates on read and on write, writes only changed keys, restores already-written keys if a write fails half-way (disk full). A key that can't be parsed is reported as `corrupt` and left **untouched**.

## Local Storage keys (spec section 10)
`ironmind_user`, `_habits`, `_daily_entries`, `_challenge` (`{starts}`), `_milestones` (celebrations already seen), `_restores` (`{history}`), `_pauses` (`{history}`), `_settings`, `_news_preferences`, plus `_meta` (`{schemaVersion, updatedAt}`), `_rollback` (undo snapshot), `_pre_migration`.

Deliberate differences from the spec's example JSON:
- Habits and entries reference habits by stable `id` (renaming never rewrites history); habits carry `createdOn` / `archivedOn`.
- **Streak, best streak, perfect days, totals, challenge progress and milestones are not stored.** The engine derives them from the log every time, so they cannot drift. `ironmind_streak` therefore does not exist; "remaining pauses/restores" (`available`) are derived from the month.
- Sanity ceilings (not product limits) guard against hostile files: 100 habits, 40,000 entries, 8 MB file.

## Backup file (`iron-mind-backup-YYYY-MM-DD.json`)
```json
{ "format": "iron-mind-backup", "app": "Iron Mind", "schemaVersion": 1,
  "exportedAt": "ISO UTC", "exportedOn": "local YYYY-MM-DD", "appVersion": "0.1.0", "timeZone": "Asia/Calcutta",
  "summary": { "...derived, informational..." },
  "checksum": { "algorithm": "SHA-256", "value": "..." },
  "data": { "user": {}, "habits": [], "entries": [], "pauses": [], "restores": [], "challengeStarts": [], "celebrations": {}, "settings": {}, "newsPreferences": {} } }
```

## Import pipeline (inspection never writes anything)
size -> JSON -> is it ours -> **version detection** (newer = refused with "update the app"; older = migrated) -> schema validation (readable paths) -> profile present -> **2-habit rule** -> checksum / summary cross-checks -> engine diagnostics -> **preview** (recomputed as of today, as of the export day, and what it will replace).

| Outcome | Examples |
|---|---|
| **Blocks** (errors) | not JSON, not an Iron Mind file, too large, newer version, unreadable version, damaged data, no profile, fewer than 2 active habits |
| **Warns** (restorable) | changed after export (checksum), no checksum, ticks for unknown habits, future/pre-start entries, forged restores/pauses (ignored), past days with < 2 habits, stale backup (streak will read lower), summary mismatch |

**Apply:** undo snapshot first (abort if it can't be written) -> save -> read back and compare -> on any difference put the previous data back. The UI requires an explicit confirmation checkbox when data would be replaced. **Undo** returns to the exact previous data. **Erase** keeps an optional undo copy. If stored data is **corrupt**, the app shows a banner, offers a raw-data export, and import is the recovery path (with explicit confirmation).

## Schema migrations
`migrations.ts` holds `MIGRATIONS[n]` (v n -> n+1), shared by Local Storage loading and import. Empty today (v1 is the first schema); the machinery is unit-tested with injected steps. Before an automatic on-disk upgrade the untouched keys are copied to `ironmind_pre_migration`.

## Tests
- `repository`, `mutations`, `backup`, `sha256`, store: rules, refusals, failure injection (full disk, dropped writes), corrupt/hostile files (fuzz, `__proto__`, markup), round-trips.
- `simulation.test.ts`: 45 random users x 120 days through the real mutations with daily save/load; after every operation schema validity, >= 2 habits today and tomorrow, no engine-ignored records, "today is frozen by habit changes"; then backup -> restore equals the original with zero warnings.
- Browser (headless Chromium, built app): export download, erase + undo, preview, confirmation gate, tampered / garbage / wrong-app / newer-version files, corrupt storage recovery, no overflow at 320 and 390 px.

## Not yet wired (later phases)
Onboarding and Home call the store actions (Phase 4+); habit management screens (Phase 9) use `addHabit` / `removeHabit` / `undoHabitRemoval` (rules already enforced and tested).
