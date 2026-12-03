import { describe, expect, it } from "vitest";
import { collectRoutes, htmlToRoute, manifestToRoutes, renderServiceWorker, versionOf } from "../../../scripts/sw-lib.mjs";

describe("htmlToRoute", () => {
  it("maps built pages to URLs and skips non-routes", () => {
    expect(htmlToRoute("index.html")).toBe("/");
    expect(htmlToRoute("news.html")).toBe("/news");
    expect(htmlToRoute("settings/profile.html")).toBe("/settings/profile");
    expect(htmlToRoute("settings.html")).toBe("/settings");
    expect(htmlToRoute("challenge/current.html")).toBe("/challenge/current");
    expect(htmlToRoute("settings/index.html")).toBe("/settings");
    expect(htmlToRoute("_not-found.html")).toBeNull();
    expect(htmlToRoute("_global-error.html")).toBeNull();
    expect(htmlToRoute("news.rsc")).toBeNull();
    expect(htmlToRoute("news.meta")).toBeNull();
    expect(htmlToRoute("settings\\profile.html")).toBe("/settings/profile");
  });
});

describe("manifestToRoutes", () => {
  const manifest = {
    routes: {
      "/": { routeType: "page", srcRoute: "/" },
      "/offline": { routeType: "page" },
      "/settings/profile": { routeType: "page" },
      "/_not-found": { routeType: "page" },
      "/_global-error": { routeType: "page" },
      "/manifest.webmanifest": { routeType: "route" },
    },
  };
  it("lists page routes only, without the underscore pages or route handlers", () => {
    expect(manifestToRoutes(manifest)).toEqual(["/", "/offline", "/settings/profile"]);
  });
  it("tolerates a missing or odd manifest", () => {
    expect(manifestToRoutes(null)).toEqual([]);
    expect(manifestToRoutes({})).toEqual([]);
    expect(manifestToRoutes({ routes: "x" })).toEqual([]);
  });
});

describe("collectRoutes", () => {
  it("works from the manifest alone when no html files are built (Vercel layout)", () => {
    expect(collectRoutes({ htmlRoutes: [], manifestRoutes: ["/offline", "/", "/style-guide"], devOnly: ["/style-guide"] })).toEqual(["/", "/offline"]);
  });
  it("merges both sources, drops nulls and duplicates", () => {
    expect(collectRoutes({ htmlRoutes: ["/", null, "/news"], manifestRoutes: ["/", "/offline"] })).toEqual(["/", "/news", "/offline"]);
  });
});

describe("versionOf", () => {
  it("changes when any file or page changes, not when order changes", () => {
    const a = versionOf("b1", ["/x.js", "/y.js"], ["/", "/news"]);
    expect(a).toMatch(/^[0-9a-f]{12}$/);
    expect(versionOf("b1", ["/y.js", "/x.js"], ["/news", "/"])).toBe(a);
    expect(versionOf("b2", ["/x.js", "/y.js"], ["/", "/news"])).not.toBe(a);
    expect(versionOf("b1", ["/x.js", "/z.js"], ["/", "/news"])).not.toBe(a);
    expect(versionOf("b1", ["/x.js", "/y.js"], ["/"])).not.toBe(a);
    expect(versionOf("b1", ["/x.js", "/y.js"], ["/", "/news"], "new worker code")).not.toBe(a);
  });
});

describe("renderServiceWorker", () => {
  const template = 'const VERSION = "__VERSION__"; const A = __ASSETS__; const R = __ROUTES__;';
  it("fills every placeholder with valid JavaScript", () => {
    const out = renderServiceWorker(template, { version: "abc", assets: ["/b.js", "/a.js"], routes: ["/"] });
    expect(out).toContain('"abc"');
    expect(() => new Function(out)).not.toThrow();
    expect(out).not.toContain("__");
    expect(out.indexOf("/a.js")).toBeLessThan(out.indexOf("/b.js"));
  });
  it("refuses a template with an unknown leftover placeholder", () => {
    expect(() => renderServiceWorker(template + " __ASSETS__", { version: "v", assets: [], routes: [] })).toThrow();
  });
});

describe("the real template", () => {
  it("renders to a service worker that parses, with no placeholder left", async () => {
    const { readFileSync } = await import("node:fs");
    const template = readFileSync("scripts/sw.template.js", "utf8");
    const out = renderServiceWorker(template, { version: "v1", assets: ["/_next/static/a.js"], routes: ["/", "/offline"] });
    expect(() => new Function(out)).not.toThrow();
    expect(out).toContain('"/offline"');
  });
});
