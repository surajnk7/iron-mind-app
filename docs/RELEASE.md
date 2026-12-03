# Release checklist

Iron Mind is a static-feeling Next.js app plus one server route (`/api/news`). Everything the person owns lives in their browser.

## 1. Automated gate (must be green)
    npm ci
    npm run check          # types, lint, 459 unit tests, 7 time zones
    npm run build          # builds the app and generates public/sw.js
    npm run e2e            # all browser suites (needs: pip install -r e2e/requirements.txt && playwright install chromium)

## 2. Configuration
| Item | Notes |
|---|---|
| `GNEWS_API_KEY` | Server-side only; never exposed to the browser. Without it the News tab shows its calm "not available" state. Free-plan limits apply (see `docs/NEWS.md`) |
| Node.js host | News needs a host that runs Node (`next start`, Vercel, a container). A pure static export would lose `/api/news` |
| HTTPS | Required for the service worker, install and notifications (localhost is exempt) |
| Cache headers | `/sw.js` must not be cached long (Next serves it with no long cache; keep it that way behind a CDN) |

## 3. Manual pass on a real phone
Do this once on an iPhone (Safari) and once on an Android phone (Chrome), on the deployed HTTPS address.

**Install and offline**
- [ ] Android: Settings → Install Iron Mind opens the install prompt; iPhone: it shows the Add to Home Screen steps. After installing, the app opens full-screen with the right icon and name
- [ ] Open every tab once, then switch on aeroplane mode: Home, Challenge, News, Journey, Settings all open; ticking a habit still saves; the offline notice shows; News shows its empty state
- [ ] Turn the connection back on: the notice goes away
- [ ] After a new deploy, the "A new version is ready" notice appears and Update loads the new version

**Core flow**
- [ ] Onboarding: name, habits (at least 2), location, challenge → Home
- [ ] Tick habits until the day completes: the Day Complete screen appears once, Continue returns to Home
- [ ] Reach a milestone day (use Backup → restore a prepared file if needed): the milestone screen shows
- [ ] Pause tomorrow from Settings → Recovery Tools; restore yesterday with a reason; the weekend session appears on Saturday/Sunday
- [ ] Export a backup, erase all data, restore the backup: everything returns

**Reminders (local only: they appear while the app is open or running in the background)**
- [ ] Notifications on, permission granted, "Show a test reminder" appears as a system notification
- [ ] Leave the app in the background for more than 10 minutes inside the 08:00–12:00 or 19:00–22:00 window with the day open: one reminder at most per window. (No reminder is expected after the app is fully closed.)

**Accessibility**
- [ ] VoiceOver (iPhone) or TalkBack (Android): Home, a sheet and a celebration are read sensibly and the focus order matches the visual order
- [ ] Hardware keyboard on desktop: every screen is operable with Tab, Enter, Space and Esc; the focus ring is always visible
- [ ] System text size at the largest setting: nothing is cut off and nothing scrolls sideways
- [ ] "Reduce motion" on: no confetti, no moving backgrounds

**Time**
- [ ] Leave the app open across midnight: the day rolls over, the week strip moves, "yesterday" becomes restorable
- [ ] Change the phone's time zone: the day follows the local date

## 4. After deploying
- [ ] `/style-guide` answers 404
- [ ] `/api/news?category=AI` returns articles (or a clear not-configured response if the key is deliberately absent)
- [ ] Lighthouse (mobile) on the live address: `python3 e2e/lighthouse.py` with `IRONMIND_URL` set; targets are in `docs/PERFORMANCE.md`

## Known limits to tell people
- Reminders are not guaranteed once the app is fully closed (no push server).
- Data lives on one device. Move it with Backup & Restore.
- The date squares in the Journey grid are smaller than 44 px.
