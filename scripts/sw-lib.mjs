/** Pure helpers for build-sw.mjs (kept separate so they can be unit tested). */
import { createHash } from "node:crypto";

/** ".next/server/app/settings/profile.html" (relative to server/app) -> "/settings/profile"; null for pages that aren't routes. */
export function htmlToRoute(relPath) {
  const p = relPath.replace(/\\/g, "/");
  if (!p.endsWith(".html")) return null;
  const name = p.slice(0, -".html".length);
  if (name.split("/").some((seg) => seg.startsWith("_"))) return null; // _not-found, _global-error
  if (name === "index") return "/";
  return "/" + name.replace(/\/index$/, "");
}

/**
 * Page routes listed in .next/prerender-manifest.json ("routes" keyed by URL, each with a routeType).
 * Next 16 with cacheComponents/PPR may not leave a plain .html file per page (and hosts like Vercel can
 * reorganise server/app), so this manifest is the layout-independent source; the .html walk is a second one.
 */
export function manifestToRoutes(manifest) {
  const entries = manifest && typeof manifest === "object" && manifest.routes && typeof manifest.routes === "object" ? Object.entries(manifest.routes) : [];
  return entries
    .filter(([url, info]) => url.startsWith("/") && info && info.routeType === "page")
    .map(([url]) => url)
    .filter((url) => !url.split("/").some((seg) => seg.startsWith("_"))); // _not-found, _global-error
}

/** Union of every source, minus development-only pages; sorted and de-duplicated. */
export function collectRoutes({ htmlRoutes = [], manifestRoutes = [], devOnly = [] }) {
  const skip = new Set(devOnly);
  return [...new Set([...htmlRoutes, ...manifestRoutes])].filter((r) => r !== null && !skip.has(r)).sort();
}

/** Short stable id for this build's file set: a changed file changes the id, so the old caches are dropped. */
export function versionOf(buildId, assets, routes, workerSource = "") {
  return createHash("sha256")
    .update(JSON.stringify([buildId, [...assets].sort(), [...routes].sort(), workerSource]))
    .digest("hex")
    .slice(0, 12);
}

export function renderServiceWorker(template, { version, assets, routes }) {
  const out = template
    .replace("__VERSION__", version)
    .replace("__ASSETS__", JSON.stringify([...assets].sort(), null, 2))
    .replace("__ROUTES__", JSON.stringify([...routes].sort(), null, 2));
  if (out.includes("__ASSETS__") || out.includes("__ROUTES__") || out.includes("__VERSION__")) throw new Error("service worker template placeholders were not all replaced");
  return out;
}
