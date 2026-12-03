// @vitest-environment node
/**
 * Runs the real service worker (scripts/sw.template.js, rendered the way the build renders it) against an
 * in-memory Cache API, to pin down what makes a first launch work offline:
 *   - install only succeeds when every built file and the "/" and "/offline" pages were saved;
 *   - built files are found by path, so a host's "?dpl=..." query string does not defeat the precache;
 *   - navigations are answered from the saved pages (or /offline) when there is no connection.
 */
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { renderServiceWorker } from "../../../scripts/sw-lib.mjs";

const ORIGIN = "https://iron.test";
const ASSETS = ["/_next/static/chunks/app.js", "/_next/static/chunks/app.css", "/art/brand/icon-192.png", "/manifest.webmanifest"];
const ROUTES = ["/", "/offline", "/news", "/settings"];

type Handler = (event: unknown) => void;
type Net = (url: string, init?: RequestInit) => Response | Promise<Response>;

/** Just enough of CacheStorage: keyed by URL, `ignoreSearch` honoured, bodies cloned like the real thing. */
class FakeCache {
  entries = new Map<string, Response>();
  private key(r: RequestInfo | URL, ignoreSearch = false) {
    const u = new URL(typeof r === "string" ? r : r instanceof URL ? r.href : r.url, ORIGIN);
    u.hash = "";
    if (ignoreSearch) u.search = "";
    return u.href;
  }
  async put(r: RequestInfo | URL, res: Response) {
    this.entries.set(this.key(r), res.clone());
  }
  async addAll(urls: string[]) {
    const got = await Promise.all(urls.map(async (u) => ({ u, res: await net(u) })));
    for (const { u, res } of got) {
      if (!res.ok) throw new TypeError("addAll: bad response for " + u);
      await this.put(u, res);
    }
  }
  async match(r: RequestInfo | URL, opts?: { ignoreSearch?: boolean }) {
    const want = this.key(r, opts?.ignoreSearch);
    for (const [k, v] of this.entries) if ((opts?.ignoreSearch ? this.key(k, true) : k) === want) return v.clone();
    return undefined;
  }
  async keys() {
    return [...this.entries.keys()].map((u) => new Request(u));
  }
}
let net: Net;

function boot(network: Net, preset?: Map<string, FakeCache>) {
  net = network;
  const handlers: Record<string, Handler> = {};
  const store = preset ?? new Map<string, FakeCache>();
  let claimed = false;
  const resolveUrl = (r: RequestInfo | URL) => (typeof r === "string" ? new URL(r, ORIGIN).href : r instanceof URL ? r.href : r.url);
  const fakeFetch = async (r: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(resolveUrl(r));
    const res = await net(u.pathname + u.search, init); // `net` is swapped by tests to switch the connection off
    // A same-origin fetch in a browser yields a "basic" response (Node's Response says "default").
    if (res.type !== "error") Object.defineProperty(res, "type", { value: "basic" });
    return res;
  };
  const NodeResponse = Response;
  const sandboxResponse = Object.assign(function (...a: ConstructorParameters<typeof Response>) {
    return new NodeResponse(...a);
  }, { redirect: (u: string, s?: number) => NodeResponse.redirect(new URL(u, ORIGIN).href, s), error: () => NodeResponse.error() });
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, h: Handler) => void (handlers[type] = h),
    skipWaiting: () => {},
    clients: { claim: async () => void (claimed = true), matchAll: async () => [], openWindow: async () => {} },
  };
  const code = renderServiceWorker(readFileSync("scripts/sw.template.js", "utf8"), { version: "test", assets: ASSETS, routes: ROUTES });
  const context = {
    self,
    caches: {
      open: async (n: string) => store.get(n) ?? store.set(n, new FakeCache()).get(n)!,
      keys: async () => [...store.keys()],
      delete: async (n: string) => store.delete(n),
    },
    fetch: fakeFetch,
    Request,
    Response: Object.assign(sandboxResponse, { prototype: Response.prototype }),
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(code, context);

  async function lifecycle(type: "install" | "activate") {
    const waits: Promise<unknown>[] = [];
    handlers[type]({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  }
  /** Dispatches a fetch event; returns the response, or null when the worker did not respond (browser handles it). */
  async function fetchEvent(path: string, mode: RequestMode = "cors", headers?: HeadersInit, method = "GET") {
    const url = path.startsWith("http") ? path : ORIGIN + path;
    const request = new Request(url, { method, headers });
    Object.defineProperty(request, "mode", { value: mode });
    let responded: Promise<Response> | null = null;
    handlers.fetch({ request, respondWith: (p: Promise<Response>) => (responded = Promise.resolve(p)) });
    return responded ? await (responded as Promise<Response>) : null;
  }
  return { store, install: () => lifecycle("install"), activate: () => lifecycle("activate"), fetchEvent, claimed: () => claimed };
}

const body = (path: string) => `body of ${path}`;
/** A server that has everything, optionally with some paths broken. */
const server =
  (broken: Record<string, "down" | "500" | "redirect"> = {}): Net =>
  (url) => {
    const path = url.split("?")[0];
    const mode = broken[path];
    if (mode === "down") throw new TypeError("Failed to fetch");
    if (mode === "500") return new Response("oops", { status: 500 });
    if (mode === "redirect") {
      const res = new Response(body("/onboarding"), { status: 200 });
      Object.defineProperty(res, "redirected", { value: true });
      return res;
    }
    return new Response(body(path), { status: 200 });
  };
const offline: Net = () => {
  throw new TypeError("Failed to fetch");
};
const names = { statics: "ironmind-static-test", pages: "ironmind-pages-test" };

describe("service worker install", () => {
  it("saves every built file and every page", async () => {
    const sw = boot(server());
    await sw.install();
    const statics = sw.store.get(names.statics)!;
    const pages = sw.store.get(names.pages)!;
    expect(statics.entries.size).toBe(ASSETS.length);
    expect([...pages.entries.keys()].sort()).toEqual(ROUTES.map((r) => ORIGIN + r).sort());
  });

  it.each(["/", "/offline"])("fails the install when %s can't be fetched, so a half-ready worker never activates", async (route) => {
    for (const mode of ["down", "500", "redirect"] as const) {
      const sw = boot(server({ [route]: mode }));
      await expect(sw.install()).rejects.toThrow();
    }
  });

  it("fails the install when a built file can't be saved", async () => {
    const sw = boot(server({ "/_next/static/chunks/app.js": "500" }));
    await expect(sw.install()).rejects.toThrow();
  });

  it("still installs when only a non-essential page can't be saved now", async () => {
    const sw = boot(server({ "/news": "down", "/settings": "500" }));
    await sw.install();
    const pages = sw.store.get(names.pages)!;
    expect([...pages.entries.keys()].sort()).toEqual([ORIGIN + "/", ORIGIN + "/offline"]);
  });

  it("clears older versions on activate and takes control of the open page", async () => {
    const old = new Map<string, FakeCache>([
      ["ironmind-static-old", new FakeCache()],
      ["ironmind-pages-old", new FakeCache()],
      ["someone-elses", new FakeCache()],
    ]);
    const sw = boot(server(), old);
    await sw.install();
    await sw.activate();
    expect([...sw.store.keys()].sort()).toEqual(["ironmind-pages-test", "ironmind-static-test", "someone-elses"]);
    expect(sw.claimed()).toBe(true);
  });
});

describe("offline launch after a successful install", () => {
  async function installedThenOffline() {
    const sw = boot(server());
    await sw.install();
    await sw.activate();
    net = offline; // the connection is gone; only the saved copies are left
    return sw;
  }

  it("serves the saved Home page for the start URL, with or without a query string or slash", async () => {
    const sw = await installedThenOffline();
    for (const path of ["/", "/?source=pwa", "/?utm_source=homescreen"]) {
      const res = await sw.fetchEvent(path, "navigate");
      expect(res?.status, path).toBe(200);
      expect(await res!.text(), path).toBe(body("/"));
    }
    expect(await (await sw.fetchEvent("/news/", "navigate"))!.text()).toBe(body("/news"));
  });

  it("serves every precached built file even when the page asks for it with a ?dpl= query (Vercel)", async () => {
    const sw = await installedThenOffline();
    for (const path of ASSETS) {
      for (const url of [path, path + "?dpl=dpl_abc123", path + "?v=2&dpl=x"]) {
        const res = await sw.fetchEvent(url);
        expect(res?.status, url).toBe(200);
        expect(await res!.text(), url).toBe(body(path));
      }
    }
  });

  it("shows the offline page, not the browser's error page, for a page that was never saved", async () => {
    const sw = await installedThenOffline();
    const res = await sw.fetchEvent("/never-visited", "navigate");
    expect(res?.status).toBe(302);
    expect(new URL(res!.headers.get("location")!, ORIGIN).pathname).toBe("/offline");
    const offlinePage = await sw.fetchEvent("/offline", "navigate");
    expect(await offlinePage!.text()).toBe(body("/offline"));
  });

  it("prefers the network when it answers, and saves that copy for later", async () => {
    const sw = boot(server());
    await sw.install();
    net = (url) => new Response("fresh " + url, { status: 200 });
    expect(await (await sw.fetchEvent("/news", "navigate"))!.text()).toBe("fresh /news");
    net = offline;
    expect(await (await sw.fetchEvent("/news", "navigate"))!.text()).toBe("fresh /news");
  });

  it("saves a built file it did not know about the first time it loads, under its path only", async () => {
    const sw = boot(server());
    await sw.install();
    net = (url) => new Response("late " + url.split("?")[0], { status: 200 });
    await sw.fetchEvent("/_next/static/chunks/late.js?dpl=d1");
    net = offline;
    expect(await (await sw.fetchEvent("/_next/static/chunks/late.js?dpl=d1"))!.text()).toBe("late /_next/static/chunks/late.js");
    expect(sw.store.get(names.statics)!.entries.has(ORIGIN + "/_next/static/chunks/late.js")).toBe(true);
  });

  it("leaves online-only requests to the browser: news API, other sites (weather), data requests, non-GET", async () => {
    const sw = await installedThenOffline();
    expect(await sw.fetchEvent("/api/news?category=AI")).toBeNull();
    expect(await sw.fetchEvent("https://api.open-meteo.com/v1/forecast?x=1")).toBeNull();
    expect(await sw.fetchEvent("/news?_rsc=abc")).toBeNull();
    expect(await sw.fetchEvent("/news", "cors", { RSC: "1" })).toBeNull();
    expect(await sw.fetchEvent("/", "navigate", undefined, "POST")).toBeNull();
    expect(await sw.fetchEvent("/sw.js")).toBeNull();
  });
});

describe("a fresh browser (never installed)", () => {
  it("has nothing to serve: the worker can only answer once its install has saved the pages", async () => {
    const sw = boot(offline);
    // No install has run: there are no saved pages, so even /offline is missing and the worker has to let the request fail.
    const res = await sw.fetchEvent("/", "navigate");
    expect(res?.type).toBe("error");
  });

  it("does not become active when the first install happens without a connection", async () => {
    const sw = boot(offline);
    await expect(sw.install()).rejects.toThrow();
    expect(sw.store.get(names.pages)?.entries.size ?? 0).toBe(0);
  });
});
