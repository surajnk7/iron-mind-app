/* Iron Mind service worker. Generated into public/sw.js by scripts/build-sw.mjs: edit the template, not the output.
 *
 * What it does:
 *  - precaches every built file (scripts, styles, fonts, art) and every page, so the whole app opens offline.
 *    Installing only succeeds once the built files AND the two pages the app cannot start without ("/" and
 *    "/offline") are saved: a worker that is active therefore always means "this device can launch offline";
 *  - pages: network first (a new deploy shows at once), falling back to the saved copy when offline or slow;
 *  - built files: cache first, matched by path only (they are content-hashed, so a cached copy is never out of date,
 *    and hosts such as Vercel add "?dpl=<deployment>" to every URL, which must not defeat the precache);
 *  - leaves /api, other sites (weather, news pictures), Next's own data requests and anything that is not a GET alone;
 *  - shows reminder notifications and opens the app when one is tapped.
 * A new version waits until the person taps "Update", so a screen is never swapped mid-use.
 */
const VERSION = "__VERSION__";
const STATIC_CACHE = "ironmind-static-" + VERSION;
const PAGE_CACHE = "ironmind-pages-" + VERSION;
const ASSETS = __ASSETS__;
const ROUTES = __ROUTES__;
const OFFLINE_URL = "/offline";
const REQUIRED_ROUTES = ["/", OFFLINE_URL];
const PAGE_TIMEOUT_MS = 4000;

/** Fetches a page for the precache. Only a plain 200 can be served later as a navigation response (not an error page, not a redirect). */
async function fetchPage(route) {
  const res = await fetch(route, { cache: "reload" });
  if (!res.ok || res.redirected || res.type !== "basic") throw new Error("could not save " + route + " (" + res.status + ")");
  return res;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const statics = await caches.open(STATIC_CACHE);
      await statics.addAll(ASSETS);
      const pages = await caches.open(PAGE_CACHE);
      // "/" and "/offline" are what a cold, offline launch needs: if either can't be saved the install fails (and is
      // retried on the next visit) instead of leaving a worker that looks ready but would show the browser's error page.
      await Promise.all(REQUIRED_ROUTES.map(async (route) => pages.put(route, await fetchPage(route))));
      // Every other page is best effort: one that can't be saved now is saved the first time it is visited.
      await Promise.all(
        ROUTES.filter((route) => !REQUIRED_ROUTES.includes(route)).map(async (route) => {
          try {
            await pages.put(route, await fetchPage(route));
          } catch {
            /* saved on first visit instead */
          }
        }),
      );
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE]);
      for (const name of await caches.keys()) {
        if (name.startsWith("ironmind-") && !keep.has(name)) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

const isBuiltFile = (path) => path.startsWith("/_next/static/") || path.startsWith("/art/") || path === "/manifest.webmanifest";

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;
  // Next's own data requests for soft navigation: if they fail, Next falls back to a full page load, which we serve below.
  if (req.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  if (req.mode === "navigate") {
    event.respondWith(page(req, url));
  } else if (isBuiltFile(url.pathname)) {
    event.respondWith(builtFile(req, url));
  }
});

/** Same page whatever the query string or trailing slash. */
const pageKey = (url) => new Request(url.origin + (url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname));

async function page(req, url) {
  const pages = await caches.open(PAGE_CACHE);
  const key = pageKey(url);
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), PAGE_TIMEOUT_MS);
    const res = await fetch(req, { signal: ctl.signal }).finally(() => clearTimeout(timer));
    if (res.ok && res.type === "basic" && !res.redirected) await pages.put(key, res.clone());
    return res;
  } catch {
    const saved = await pages.match(key);
    if (saved) return saved;
    // Not saved, and no connection. Redirect (not serve it in place) so the offline page's own data matches its URL.
    return (await pages.match(OFFLINE_URL)) ? Response.redirect(OFFLINE_URL, 302) : Response.error();
  }
}

async function builtFile(req, url) {
  const statics = await caches.open(STATIC_CACHE);
  // Path only: the same file may be asked for with a "?dpl=..." (or any other) query string.
  const key = new Request(url.origin + url.pathname);
  const hit = await statics.match(key);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await statics.put(key, res.clone());
  return res;
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) {
            try {
              await client.navigate(target);
            } catch {
              /* focusing is enough */
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
