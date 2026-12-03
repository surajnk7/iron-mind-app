/**
 * Runs after `next build`: lists every built file and page and writes public/sw.js from the template.
 * (Next serves public/ from disk, so the file is picked up by `next start` and by deployments.)
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { collectRoutes, htmlToRoute, manifestToRoutes, renderServiceWorker, versionOf } from "./sw-lib.mjs";

const root = process.cwd();
const walk = (dir) =>
  !existsSync(dir)
    ? []
    : readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        return statSync(full).isDirectory() ? walk(full) : [full];
      });
const web = (full, base) => relative(base, full).split(sep).join("/");

const staticDir = join(root, ".next", "static");
const publicArt = join(root, "public", "art");
const serverApp = join(root, ".next", "server", "app");

const assets = [
  ...walk(staticDir)
    .filter((f) => !f.endsWith(".map"))
    .map((f) => "/_next/static/" + web(f, staticDir)),
  ...walk(publicArt).map((f) => "/art/" + web(f, publicArt)),
  "/manifest.webmanifest",
];
// Development-only pages answer 404 in production; there is nothing worth saving.
const DEV_ONLY = new Set(["/style-guide"]);
// Two independent sources, because the layout of .next/server/app differs between local builds and hosts
// (Vercel, cacheComponents/PPR): the prerender manifest (always written) and the built .html files (when present).
const htmlRoutes = walk(serverApp).map((f) => htmlToRoute(web(f, serverApp)));
const manifestPath = join(root, ".next", "prerender-manifest.json");
const manifestRoutes = existsSync(manifestPath) ? manifestToRoutes(JSON.parse(readFileSync(manifestPath, "utf8"))) : [];
const routes = collectRoutes({ htmlRoutes, manifestRoutes, devOnly: [...DEV_ONLY] });
if (!routes.includes("/") || !routes.includes("/offline")) {
  throw new Error(
    `expected / and /offline among the built pages, got: [${routes.join(", ")}] ` +
      `(${htmlRoutes.filter(Boolean).length} from .next/server/app/*.html, ${manifestRoutes.length} from .next/prerender-manifest.json)`,
  );
}

const buildId = readFileSync(join(root, ".next", "BUILD_ID"), "utf8").trim();
const template = readFileSync(join(root, "scripts", "sw.template.js"), "utf8");
const version = versionOf(buildId, assets, routes, template);
writeFileSync(join(root, "public", "sw.js"), renderServiceWorker(template, { version, assets, routes }));
console.log(`service worker ${version}: ${assets.length} files, ${routes.length} pages`);
