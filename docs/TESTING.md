# Testing

Three layers, from fast to slow. `npm run check` runs the first; the browser suites need a production build.

## 1. Static and unit (seconds)
| Command | What it does |
|---|---|
| `npm run typecheck` | TypeScript, strict |
| `npm run lint` | ESLint (Next, React hooks, jsx-a11y) |
| `npm test` | Vitest: the domain engine, storage and backup, view-models, news and weather services, PWA helpers and reminders (29 files, 485 tests) |
| `npm run test:tz` | The same tests in 7 time zones (UTC, New York, Kolkata, Auckland, London, Kiritimati, São Paulo). Dates are the easiest thing to get wrong, so this is not optional |
| `npm run check` | All of the above |

The domain engine (`src/domain`) is pure and has no clock: tests pass "today" in, so streaks, pauses, restores and challenges are tested on exact dates, and the time-zone run repeats them in other zones.

## 2. Browser suites (about 10 minutes)
Real Chromium driven by Playwright (Python), against `next start`.

    npm run build
    pip install -r e2e/requirements.txt && playwright install chromium   # once
    npm run e2e                  # everything
    npm run e2e:a11y             # accessibility only
    npm run e2e:perf             # first-load size budgets
    python3 e2e/run_all.py pwa journey   # any suites whose name contains these words

`run_all.py` starts the app if nothing is running at `IRONMIND_URL` (default `http://localhost:3125`) and stops it again. Set `CHROMIUM_PATH` to use a specific browser binary. A suite fails if it exits with an error or prints a line beginning `FAIL `. Screenshots, logs and reports go to `e2e/out`.

| Suite | Covers |
|---|---|
| `suite_core` | onboarding, Home, ticking habits, persistence across reloads |
| `suite_home` | Home states (open, at risk, done, paused, weekend session), banners, weather, layout at 320 px |
| `suite_celebrate` | Day Complete, milestones, challenge completion, queue order, Esc and Continue |
| `suite_challenge` | Challenge list and detail, tiers, the Day Wall |
| `suite_journey` | Journey, Calendar, day details, paused and restored markers |
| `suite_recovery` | Restore (reasons, once a month, midnight cut-off), Pause, weekend sessions, with a fixed clock |
| `suite_settings` | the Settings list, Profile, Notifications, Habits (add, edit, remove, undo), Location, Backup and Restore, erase |
| `suite_location` | "Use my current location" shows the city, in Settings, onboarding and on Home; offline fallback; repair of older saved places; denied permission |
| `suite_news` | News tab, categories, empty and error states, the server route (key missing, upstream errors) |
| `suite_pwa` | manifest, service worker, a first launch offline after one online visit, a truly offline cold start of every screen, update flow, install row, nine reminder scenarios |
| `a11y_routes`, `a11y_states`, `a11y_keyboard` | see `docs/ACCESSIBILITY.md` |
| `perf_budget` | see `docs/PERFORMANCE.md` |

Time-dependent screens use a fixed browser clock (`page.clock`), so they do not depend on when the suite is run. News and weather requests are answered with fixtures: the suites never need the network or a `GNEWS_API_KEY`.

The offline test stops the server for real. Playwright's own "offline" switch does not apply to service-worker fetches, so it would pass even if offline support were broken.

Other tools in `e2e/`: `lighthouse.py` (optional Lighthouse run) and `layout_shift.py` (lists what moved during load, for chasing layout shift).

## 3. Before a release
Automated checks do not replace using the app. `docs/RELEASE.md` has the manual checklist (real phone, install, offline, screen reader, a midnight crossing).

## Writing a new check
- Domain rule → a Vitest test beside the code, with explicit dates.
- A screen or flow → add to the matching `suite_*.py` using `helpers.seed(...)` to put the app in a known state; use `check(name, condition)`.
- Anything involving "today" → set the clock first (`page.clock.set_fixed_time(...)`).
