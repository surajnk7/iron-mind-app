# Iron Mind

Discipline-focused habit app: streaks, challenges, milestones. Local-first, installable, offline-capable PWA.

## Status
**All twelve phases are complete.** Phase 12 (accessibility, performance, end-to-end testing) was the final quality pass.

| Phase | Delivered | Doc |
|---|---|---|
| 0-1 | Assets, scaffold, design tokens, shell | `docs/DESIGN_TOKENS.md` |
| 2 | Domain engine (streaks, thresholds, challenges, restore, pause, milestones) | `docs/DOMAIN_RULES.md` |
| 3 | Storage, Backup & Restore | `docs/STORAGE_AND_BACKUP.md` |
| 4 | Onboarding and Home | `docs/HOME_AND_ONBOARDING.md` |
| 5 | Celebrations | `docs/CELEBRATIONS.md` |
| 6 | Challenge screens | `docs/CHALLENGES.md` |
| 7 | Journey and Calendar | `docs/JOURNEY_AND_CALENDAR.md` |
| 8 | Restore, Pause, weekend sessions | `docs/RECOVERY.md` |
| 9 | Settings and habit management | `docs/SETTINGS.md` |
| 10 | News and weather | `docs/NEWS.md` |
| 11 | PWA, offline, reminders | `docs/PWA.md` |
| 12 | Accessibility, performance, end-to-end tests, release checklist | `docs/ACCESSIBILITY.md`, `docs/PERFORMANCE.md`, `docs/TESTING.md`, `docs/RELEASE.md` |

## Run
    npm install
    npm run dev          # http://localhost:3000   (style guide, development only: /style-guide)
    npm run build && npm start     # build also generates the service worker (public/sw.js)
    npm run check        # types + lint + unit tests + 7 time zones
    npm run e2e          # browser suites against a production build (see docs/TESTING.md)

## Stack
Next.js 16.4 (App Router, Turbopack, `cacheComponents` on) - React 19.3 - TypeScript strict - Tailwind v4 - Lucide - Vitest.
Font: Plus Jakarta Sans (OFL), self-hosted. No dark theme by design (`color-scheme: light`).

## Layout
    src/app/(app)/        tab routes inside the phone-width shell: /, /challenge, /news, /journey
    src/app/style-guide/  living design-system page (development only; 404 in production)
    src/components/ui/    primitives (button, card, chip, pill, icon-circle, check-circle, section-title)
    src/components/shared presentational pieces (habit-card, stat-card, date-pill, heat-cell)
    src/components/shell/ app shell, bottom nav, screen header
    src/domain/           pure rules engine: streak, threshold, challenge, restore, pause, milestones (docs/DOMAIN_RULES.md)
    src/storage/          schemas (zod), repository, migrations, pure mutations, backup/restore (docs/STORAGE_AND_BACKUP.md)
    src/state/            Zustand store + bootstrap (midnight rollover, storage banner)
    src/features/settings Backup & Restore UI (/settings)
    src/features/home     Home screen (docs/HOME_AND_ONBOARDING.md)
    src/features/celebrations Day Complete / milestone / challenge screens (docs/CELEBRATIONS.md)
    src/features/challenge  Challenges list + Current Challenge with the Day Wall (docs/CHALLENGES.md)
    src/features/journey    Journey + Calendar with day details (docs/JOURNEY_AND_CALENDAR.md)
    src/features/news       News tab: digest, categories, latest feed (docs/NEWS.md)
    src/features/pwa        Service worker registration, offline notice, updates, install, reminders (docs/PWA.md)
    src/features/settings   Settings hub, Profile, Notifications, Habits, Location, Backup (docs/SETTINGS.md)
    src/features/recovery   Restore + Pause screens, Recovery Tools, weekend sessions (docs/RECOVERY.md)
    src/features/onboarding 7-step first-run flow (/onboarding)
    scripts/              build-sw.mjs renders public/sw.js after `next build`
    e2e/                  Playwright suites, accessibility audits, budgets (docs/TESTING.md)
    src/services/         weather (Open-Meteo geocoding + forecast)
    src/lib/              utils (cn), scene (time-of-day), contrast
    src/styles/tokens.css single source of truth for design tokens
    public/art/           approved, optimised art (Phase 0)
    docs/                 DESIGN_TOKENS.md, DOMAIN_RULES.md, STORAGE_AND_BACKUP.md, HOME_AND_ONBOARDING.md, reference/ui_reference.pdf

## Notes
- shadcn/ui: the registry (ui.shadcn.com) was unreachable from the build sandbox, so primitives are hand-written in shadcn style
  (cva + Radix Slot + `cn`). `npx shadcn add` still works later.
- `npm audit`: 0 vulnerabilities in production dependencies (`npm audit --omit=dev`); remaining findings are in dev tooling only.
- Local-storage UI must avoid server/client mismatches: the clock and stored data are read only after mount (Home shows a skeleton first).

## Configuration

`GNEWS_API_KEY` (server-side, see `.env.example`) turns on the News tab's feed. Without it the tab shows "No news available" and everything else works. Get a key at https://gnews.io (free plan: 100 requests a day).
