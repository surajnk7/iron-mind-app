# PWA, offline and reminders (Phase 11)

Iron Mind installs to the home screen, opens with no connection, and can remind the person to finish the day.
There is no backend: everything here runs on the device.

## Installability
- `src/app/manifest.ts`: standalone, portrait, `id`/`start_url` `/`, theme and background `#f7fbfe`, icons 192, 512 and a maskable 512 (`public/art/brand`).
- `layout.tsx` adds the Apple web-app metadata (title, status bar) and the apple touch icon.
- Settings has an **Install Iron Mind** row (`features/pwa/install-row.tsx`). Where the browser offers `beforeinstallprompt` it opens the real install prompt; on iPhone/iPad Safari it shows the Share → Add to Home Screen steps. It is hidden when already running installed.

## Offline
The service worker is generated, not hand-maintained: `scripts/sw.template.js` is rendered by `scripts/build-sw.mjs` after `next build` (`npm run build` does both) into `public/sw.js` (git-ignored).

- **Precache at install:** every file in `.next/static`, `public/art`, the manifest, and the HTML of every built route (about 18 pages). Installing is all-or-nothing for what a cold offline launch needs: if any built file, `/` or `/offline` can't be saved, the install **fails** and is retried on the next visit, so an *active* worker always means "this device can launch offline". Other pages are best effort and are saved on first visit if they could not be saved at install.
- **Pages:** network first with a 4 s timeout, saved copy when the network fails or is slow. A URL that was never saved, offline, redirects to `/offline` ("This page isn't saved on your device yet").
- **Built files:** cache first, matched by **path only**. Hosts such as Vercel (skew protection) add `?dpl=<deployment>` to every `/_next/static/...` URL; matching on the full URL made the precached copies miss, so a freshly installed app only worked offline after it had loaded the files once under the worker.
- **Not saved:** development-only pages (`/style-guide` answers 404 in production).
- **Not touched:** non-GET requests, other origins, `/api/*` (so News is simply unavailable offline and shows its calm empty state), and Next's own soft-navigation (RSC) requests; when those fail Next falls back to a normal page load, which the worker serves from the cache.
- **Data:** habits, ticks and progress live in `localStorage`, so they work and save offline. A small notice says "You're offline. Everything still works, and your progress is saved on this device."
- Cache names carry a version (hash of build id, file list and worker source); old caches are deleted on activate.
- The worker is registered only in production builds. Development has no service worker.

### First launch offline: what is and isn't possible
- **After the first successful online visit** (the worker has installed and is active, usually a few seconds after the page loads), Iron Mind launches offline, including after closing and reopening the installed app. `usePwa(s => s.offlineReady)` is true from that point, and the Install row says "Works offline" only then.
- **On a device that has never loaded Iron Mind online** there is nothing on the device to launch: the browser shows its own "You're offline" page. No web app can avoid this; the first visit has to happen online, and the person should stay connected for a few seconds so the install can finish. If the connection drops before then, the install fails safely and runs again on the next online visit.
- Installing to the home screen before that moment does not change this; the app's files are only on the device once the worker has finished its install.

## Updates
A new worker installs in the background and **waits**. A "A new version is ready" notice appears with an **Update** button; tapping it activates the worker and reloads. Nothing changes under the person's feet mid-session.

## Reminders
> **Reminders are not guaranteed once Iron Mind is fully closed.** They are local-only: no server and no Web Push is involved. A reminder can appear only while the app is open or still running in the background of the device. Whether a phone keeps a backgrounded web app alive is up to the operating system and browser, and installing the app to the home screen helps but does not promise it. Delivery to a fully closed app needs Web Push plus a small server, which is deliberately out of scope for now and is the natural next step if it is wanted.

Rules (`features/pwa/reminders.ts`, pure and unit tested):
- The setting is on **and** browser permission is granted.
- Never while the app is visible. Only after the app has been hidden for 10 minutes.
- Checked every 60 s and when the app visibility changes.
- Each at most once per day, remembered in `ironmind_reminders_sent` (a disposable cache outside backups).
- Only when today is still open: not when the day is complete, paused, or before the journey starts.
- **Morning** (08:00 to 12:00): "Keep the streak alive today."
- **Evening** (19:00 to 22:00): "You're 1 task away from maintaining your streak." when one habit remains, otherwise "You're close to maintaining today's streak."
- Tapping a reminder focuses the app (or opens it).
- Settings → Notifications has a **Show a test reminder** button when reminders are on and allowed, and states the limit above in plain words.

**Implementation decisions, not specification requirements.** The product documents give the two messages but no times. The 08:00–12:00 and 19:00–22:00 windows, the 10-minute "away" delay, the once-per-day limit and the 60-second check are choices made here. Change them in `features/pwa/reminders.ts` (`WINDOWS`) and `reminder-host.tsx` (`AWAY_GRACE_MS`). The two evening wordings also come from two different source documents (the app rules for one task left, the PRD otherwise).

## Decisions (confirmed)
1. **Local-only reminders** stay for now, documented above as not guaranteed after the app is fully closed. Web Push can be considered later.
2. **Celebrations stay inside the app.** Milestone and challenge celebrations appear on screen at completion; they are not system notifications.
3. **Reminder times** (the windows and the 10-minute delay) are kept as implemented and are documented as implementation decisions.
4. **The Install row and the test-reminder button stay**, since they work and fit the design. They are additions that are not on the reference screens.
5. **Updates need a tap.** A new version waits behind the "Update" button.
6. **News** keeps the server-side GNews integration. Live news needs `GNEWS_API_KEY` and a host that runs Node.js (the key never reaches the browser). Article images from other hosts are not cached.
7. Pages that were never visited and are not built (unknown URLs) redirect to `/offline` when there is no connection.

## Testing
- Unit: `src/features/pwa/*.test.ts`, including the service-worker build helpers (`sw-lib.test.ts`).
- Unit: `src/features/pwa/service-worker.test.ts` runs the real worker against an in-memory Cache API: install saves everything and fails when `/`, `/offline` or a built file can't be saved, precached files are found with a `?dpl=` query, navigations are served offline (start URL with query strings, unsaved page to `/offline`), online-only requests are left alone, and a never-installed worker has nothing to serve.
- Browser: `e2e/suite_pwa.py` checks manifest and icons, worker scope, precache counts, a first launch offline after a single online visit (no reload; includes a `?dpl=` request for every saved script and style), the Install row promise, a real offline cold start (the suite stops the server, because Playwright's offline mode does not reach service-worker fetches), every tab and deep routes offline, ticking offline, update flow, install row variants, nine reminder scenarios, test reminder, and the 320px offline page.
