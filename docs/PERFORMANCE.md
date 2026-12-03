# Performance (Phase 12)

Iron Mind is local-first: after the first visit every screen is served from the service worker's cache and the data is read from `localStorage`, so there is no loading spinner and no network on the path to a screen. What is measured here is the **cold first visit**, which is the slowest the app ever is.

## Results (production build, Lighthouse mobile, simulated slow 4G and 4x CPU slowdown)
Measured with `python3 e2e/lighthouse.py` on seeded data, on a quiet machine.

| Screen | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| Home `/` | 92 | 100 | 96 | 100 | 1.5 s | 350 ms | 0 |
| Journey | 87 | 100 | 100 | 100 | 1.7 s | 510 ms | 0 |
| Challenge | 89 | 100 | 100 | 100 | 1.6 s | 440 ms | 0 |
| News | 90 | 100 | 96 | 100 | 1.7 s | 410 ms | 0.03 |
| Settings | 92 | 100 | 100 | 100 | 0.8 s | 360 ms | 0.03 |
| Onboarding | 94 | 100 | 100 | 100 | 1.3 s | 280 ms | 0 |

Notes
- Scores move by a few points from run to run and with other work on the machine; read them as a range.
- "Best practices" 96 on Home and News is a console error from the weather and news requests being blocked in the test sandbox, not from the app.
- **Total Blocking Time is the weakest number**, and it is a lab figure: the 4x slowdown models a low-end phone. It is almost all script parsing and evaluation of the framework and libraries (below). A mid-range phone is well under it.
- Real use is faster than the table: from the second visit on, scripts, styles and art come from the service worker's cache.

## What a cold visit downloads (compressed)
| | Size |
|---|---|
| React and the Next.js client | about 115 KB |
| Validation library (zod/mini) and storage | about 28 KB |
| App code, per screen | 40 to 75 KB |
| Icons | about 19 KB |
| CSS | 9 KB |
| Images on first paint | 2 to 15 KB |
| **First-load total per screen** | **about 240 to 310 KB** |

`npm run e2e:perf` fails the build if a screen grows past its budget (JS 320 KB, CSS 16 KB, images 40 KB, total 400 KB; the two form screens 240 KB of JS).

## Changes made in Phase 12
- **Layout shift on Settings fixed (0.62 to 0.03).** The page rendered a shorter list before saved data loaded, then pushed everything down. It now holds the exact space.
- **Switched the data validation library to `zod/mini`**, with only the English messages loaded: 13 KB less on every screen. The saved-data format and the Restore preview's messages are unchanged (all 459 unit tests pass unmodified).
- **The development style-guide page no longer ships** (and is no longer saved by the service worker).
- **Smallest text raised from 11 px to 12 px**, which Lighthouse's legibility audit asks for.

## Already in place (earlier phases)
- Route-level code splitting; the celebration animation library and confetti load only when a celebration shows.
- Static prerendering for every screen; the clock and saved data are read after mount so the HTML is the same for everyone.
- Self-hosted font and optimised art (WebP and SVG).
- Service worker precache of every built file and page, versioned by content, with old caches deleted on update.
- News is fetched through `/api/news`, cached on the server for two hours, and never blocks first paint.

## Where to go next if more is wanted
1. Replace the validation library with hand-written checks for the saved-data shape (about another 25 KB).
2. Trim icons to the ones actually used per screen.

## How to measure
    npm run build && npm start
    npm run e2e:perf                       # size budgets
    npm run lighthouse                      # needs lighthouse on PATH (npm i -D lighthouse)
    python3 e2e/layout_shift.py /settings   # lists layout shifts and what moved
