# News and weather (Phase 10)

Source: spec 3.12 (Tech News Feed), 5.12 (News flow), 7.15 (empty states), 9.8 (external APIs), 10.10 (`ironmind_news_preferences`); reference page 11. News must feel like part of the habit app: no social feed, comments, likes or sharing.

## How the feed works

```
browser  --GET /api/news?category=AI-->  Next route handler  --GNews search-->  gnews.io
   |                                          |  ("use cache": 2 hours, shared by all visitors)
   +-- Local Storage `ironmind_news_cache`    +-- the API key lives only here (GNEWS_API_KEY)
```

- **The key never reaches the browser.** GNews needs a key and a static PWA can't hide one, so the app asks its own `/api/news` route. Without `GNEWS_API_KEY` the route answers 503 `not-configured` and the screen shows the calm "No news available" state.
- **Quota:** GNews' free plan allows 100 requests a day, 10 articles each. Each category is cached on the server for 2 hours (5 categories x 12 refreshes = 60 requests a day) and failures are never cached. The free plan also delays articles by about 12 hours and truncates content; we only use title, link, picture, source and time.
- **Validation:** every article is checked before it is shown: https links only (no `javascript:` or `data:`), a title and a valid time are required, duplicates are dropped. Links open in a new tab with `noopener noreferrer`; pictures load with no referrer.
- **Offline:** the last answer per category is saved on the device and shown immediately on the next visit. A copy under 2 hours old is reused without asking; if refreshing fails, the saved copy stays on screen with "Showing saved news from 3h ago". Copies older than 3 days are dropped. The cache is disposable: not in backups, wiped by Erase all data.

## The screen (`/news`)

- Header: greeting, name, place and temperature (the same compact line as Home). The bell is decorative.
- **Today's Tech Digest**: the first three of your categories with how many stories each has right now; tapping one filters the feed.
- **News Categories**: a scrolling row of the five categories (Artificial Intelligence, Cybersecurity, Programming, Cloud Computing, Startups). Tap one to filter, tap again to clear. **See All** opens a sheet where you switch categories on or off (saved in `ironmind_news_preferences`; at least one always stays on).
- **Latest News**: newest first, ten at a time with "Show more". Each row: picture (or a category tile if none), category, headline, source and age.
- States: loading skeleton, saved-copy note, and a minimal "No news available" with Try again (spec 7.15).

## Weather polish

The last Open-Meteo reading is now also kept on the device (`ironmind_weather_cache`), so a cold start without a connection still shows a recent temperature on Home and News. It is shown only for the same place and only up to 3 hours old; otherwise nothing is shown (never a stale temperature for a different city).

## Code

`src/services/news.ts` (pure: parsing, merging, cache, `loadNews`), `src/services/gnews.ts` (server fetch, queries), `src/app/api/news/{route,load-category}.ts`, `src/features/news/*`, `src/lib/local-cache.ts`, `src/services/use-weather.ts`. Tests: `news.test.ts`, `gnews.test.ts`, `weather.test.ts`, and the mutation test for the one-category floor.

## Decisions

1. GNews (not NewsAPI): its free plan allows production use of a key; NewsAPI's free plan is development-only. Needs `GNEWS_API_KEY` at deploy.
2. The key is kept server-side behind `/api/news`, so the app is no longer a pure static site: News needs a Node/Vercel host (the rest still works offline).
3. "See All" opens the category on/off sheet (the spec stores preferred categories but defines no other place to edit them).
4. Reference extras not built: read-time estimates (the API gives none), the "Most Recent" sort menu (the feed is always newest first, so it is a plain label), the digest card's chevron (no destination), the bell's unread dot and link.
5. Category searches are keyword queries (`src/services/gnews.ts`), a starting point to tune against real results.
