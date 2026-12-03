# Phase 4 — Onboarding and Home

## Onboarding (`/onboarding`, `src/features/onboarding`)
Seven steps, one screen each, with progress dots and a focused heading per step:
welcome → name → notifications → location → habits → 100-Day Challenge → ready.

| Step | Rule |
|---|---|
| Name | 1–40 visible characters (trimmed). |
| Notifications | Optional. Asks the browser for permission only when the user taps "Enable"; a denial is shown calmly and the flow continues. |
| Location | Optional. City search (Open-Meteo geocoding, debounced) or "Use my current location" (shown as the city name). Skipping turns weather off. |
| Habits | Four defaults pre-selected, custom habits can be added (name ≤ 40, unique ignoring case, icon picker). **At least 2 must be selected** (confirmed rule 4). |
| Challenge | Explicit choice: start the 100-Day Challenge today, or later. |
| Ready | Summary, then `completeOnboarding` is persisted *before* navigating Home. |

Initial habits are the only habits that start today; every later change follows the next-day rule.
Already-onboarded users are redirected from `/onboarding` to Home; everyone else is redirected from any
screen to `/onboarding` (except `/settings` and `/style-guide`, so data can be restored from a backup).

## Home (`/`, `src/features/home`)
All numbers come from `buildHomeView(data, evaluation, today)`; nothing is stored or recomputed in components.

- **Header** — time-of-day scene (morning/afternoon/evening/night, night uses white text), greeting, name,
  location • temperature. Settings gear top right. The clock is read only after mount (see below).
- **Week strip** — Monday-first, today highlighted, not tappable (display only until the Journey phase).
- **Progress card** — 240° arch gauge, `value / max` of the active challenge, "n% Complete" pill, daily quote.
  Per rule Q2: after finishing 100 days the gauge reads `101 / 200` once the streak continues, and only resets
  to `0 / 200` if the streak breaks. When a tier is complete and the next is offered, a "Start the N Day
  Challenge" link appears beside the count.
- **Today's Habits** — tap to tick/untick (persisted first, then shown). Message line: how many more are needed,
  "Done for today", paused, or not started. A habit removed today shows "Ends tomorrow".
- **Banners** (one at a time): *at-risk* (yesterday missed, streak held, restore available), *quota-used*
  (missed, restore already used this month), *paused today*, *pause tomorrow*, *not started yet*.
- **Shortcuts** — Location and Weather → Settings location card; Calendar and Progress → Journey.

### Day states
| State | Ticking | Notes |
|---|---|---|
| open | yes | needs `max(2, ceil(50%))` ticks |
| met | yes | requirement satisfied, extra ticks allowed |
| paused | no | habits disabled, nothing recorded, streak neutral (rule 1) |
| inactive | no | before the start date or no habits |

## Weather (`src/services/weather.ts`)
Open-Meteo geocoding + current forecast, WMO weather codes mapped to a label and a Lucide icon, day/night aware.
30-minute in-memory cache, refreshed when the app becomes visible. Offline or failing: the weather simply
isn't shown; nothing else on Home depends on it.

## Prerender note
`cacheComponents` forbids reading the clock while prerendering, so the store starts with a placeholder date and
the scene hook returns `null` until mounted; Home shows a skeleton until `hydrate()` has set the real date.

## Verification
- Vitest: `view-model`, `gauge-math`, `weather`, `onboarding/model` tests (359 total pass; also under 5 time zones).
- Playwright (chromium): 48 Home/onboarding checks (all steps, states, banners, four scenes, 320–430px widths,
  no horizontal overflow, no console errors) and the Phase 3 settings/backup suite.

## Open assumptions (please confirm or change)
1. **Reminders**: browsers cannot fire notifications while the app is closed without a push service. Onboarding
   stores the preference and permission only; the real reminder mechanism is decided in Phase 11.
2. **Weather** needs a network connection. It was pulled forward from Phase 10 because Home shows it.
3. Device geolocation is named by its city or locality. Open-Meteo has no reverse geocoding, so the coordinates are sent once to BigDataCloud's keyless client endpoint (`reverseGeocode` in `src/services/weather.ts`); this is a second third-party call that receives the person's coordinates, made only when they tap "Use my current location" (and, once, to repair a saved placeholder). If no name can be found (offline, unnamed area) the place is saved as its coordinates (`13.34°N, 74.74°E`), weather still works, and `LocationNameRepair` swaps in the real name when a lookup succeeds. A place saved by an earlier build as "Current location" is repaired the same way. The words "Current location" are never shown.
4. The reference's bell icon is omitted (no notification centre in the spec).
5. The at-risk banner is informational; its Restore button arrives with the Restore flow (Phase 8).
6. Shortcut destinations and the quote's arrow (→ Journey) are my choice; the spec doesn't define them.
