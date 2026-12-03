import { describe, expect, it } from "vitest";
import {
  FRESH_MS,
  KEEP_MS,
  countByCategory,
  loadNews,
  mergeFeed,
  parseArticles,
  safeHttpsUrl,
  timeAgo,
  toArticle,
  validateCache,
  type Article,
  type Fetch,
  type NewsCache,
} from "./news";

const NOW = new Date("2026-10-12T12:00:00Z");
const raw = (over: Record<string, unknown> = {}) => ({
  title: "  OpenAI  releases new model ",
  url: "https://example.com/a",
  image: "https://img.example.com/a.jpg",
  publishedAt: "2026-10-12T09:00:00Z",
  source: { name: "The Verge" },
  ...over,
});
const art = (id: string, at: string, category: Article["category"] = "AI"): Article => ({ id: `https://x.com/${id}`, title: id, url: `https://x.com/${id}`, image: null, source: "X", publishedAt: at, category });

describe("safeHttpsUrl", () => {
  it("accepts only https links", () => {
    expect(safeHttpsUrl("https://a.com/x?y=1")).toBe("https://a.com/x?y=1");
    for (const bad of ["http://a.com", "javascript:alert(1)", "data:text/html,hi", "//a.com", "not a url", "", 5, null, "https://" + "a".repeat(2100)]) expect(safeHttpsUrl(bad)).toBeNull();
  });
});

describe("toArticle", () => {
  it("cleans text and keeps what matters", () => {
    expect(toArticle(raw(), "AI")).toEqual({ id: "https://example.com/a", title: "OpenAI releases new model", url: "https://example.com/a", image: "https://img.example.com/a.jpg", source: "The Verge", publishedAt: "2026-10-12T09:00:00.000Z", category: "AI" });
  });
  it("drops items it can't show honestly", () => {
    for (const bad of [null, "x", {}, raw({ title: "  " }), raw({ url: "javascript:alert(1)" }), raw({ url: "http://plain.com" }), raw({ publishedAt: "yesterday" }), raw({ publishedAt: undefined })]) expect(toArticle(bad, "AI")).toBeNull();
  });
  it("falls back for a missing picture or source", () => {
    expect(toArticle(raw({ image: null, source: undefined, url: "https://www.techcrunch.com/p" }), "Startups")).toMatchObject({ image: null, source: "techcrunch.com" });
    expect(toArticle(raw({ image: "http://insecure.com/i.jpg" }), "AI")?.image).toBeNull();
  });
});

describe("parseArticles", () => {
  it("skips bad items and duplicates, rejects a body without articles", () => {
    const out = parseArticles({ articles: [raw(), raw(), { nope: 1 }, raw({ url: "https://example.com/b" })] }, "AI");
    expect(out?.map((a) => a.url)).toEqual(["https://example.com/a", "https://example.com/b"]);
    expect(parseArticles({ articles: "x" }, "AI")).toBeNull();
    expect(parseArticles(null, "AI")).toBeNull();
    expect(parseArticles({ articles: [] }, "AI")).toEqual([]);
  });
});

describe("mergeFeed / countByCategory", () => {
  it("sorts newest first and shows a story once, under the first category", () => {
    const a = art("a", "2026-10-12T08:00:00Z", "AI");
    const dupInCloud = { ...a, category: "Cloud" as const };
    const b = art("b", "2026-10-12T10:00:00Z", "Cloud");
    const merged = mergeFeed([[a], [dupInCloud, b]]);
    expect(merged.map((x) => x.title)).toEqual(["b", "a"]);
    expect(merged[1].category).toBe("AI");
    expect(countByCategory(merged)).toEqual({ AI: 1, Cybersecurity: 0, Programming: 0, Cloud: 1, Startups: 0 });
  });
});

describe("timeAgo", () => {
  it("reads naturally", () => {
    const t = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
    expect(timeAgo(t(20_000), NOW)).toBe("just now");
    expect(timeAgo(t(5 * 60_000), NOW)).toBe("5m ago");
    expect(timeAgo(t(3 * 3_600_000), NOW)).toBe("3h ago");
    expect(timeAgo(t(2 * 86_400_000), NOW)).toBe("2d ago");
    // a week or older shows the reader's local calendar date, so the expectation uses the same local formatting
    expect(timeAgo(t(10 * 86_400_000), NOW)).toBe(new Date(t(10 * 86_400_000)).toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
    expect(timeAgo(t(10 * 86_400_000), NOW)).toMatch(/^\d{1,2} [A-Z][a-z]{2}$/);
    expect(timeAgo("garbage", NOW)).toBe("");
  });
});

describe("validateCache", () => {
  const entry = (at: string) => ({ fetchedAt: at, articles: [raw()] });
  it("keeps valid recent entries and drops everything else", () => {
    const got = validateCache({ AI: entry("2026-10-12T10:00:00Z"), Cloud: entry("2026-10-01T10:00:00Z"), Startups: { fetchedAt: "2099-01-01T00:00:00Z", articles: [] }, Programming: { fetchedAt: "x", articles: [] }, Bogus: entry("2026-10-12T10:00:00Z") }, NOW);
    expect(Object.keys(got ?? {})).toEqual(["AI"]);
    expect(got?.AI?.articles).toHaveLength(1);
  });
  it("tolerates junk", () => {
    expect(validateCache(null, NOW)).toBeNull();
    expect(validateCache("x", NOW)).toBeNull();
    expect(validateCache({ AI: { fetchedAt: "2026-10-12T10:00:00Z", articles: [{ url: "javascript:1" }] } }, NOW)?.AI?.articles).toEqual([]);
    expect(KEEP_MS).toBeGreaterThan(FRESH_MS);
  });
});

describe("loadNews", () => {
  const ok = (items: unknown[]) => ({ ok: true, status: 200, json: async () => ({ ok: true, articles: items }) });
  const fail = (status: number) => ({ ok: false, status, json: async () => ({}) });
  const calls: string[] = [];
  const router = (map: Record<string, ReturnType<typeof ok> | ReturnType<typeof fail> | "throw">): Fetch => async (url) => {
    calls.push(url);
    const c = new URL(url, "https://app.test").searchParams.get("category") ?? "";
    const r = map[c];
    if (r === "throw") throw new Error("offline");
    return r ?? fail(500);
  };

  it("fetches each enabled category once, merges, and caches", async () => {
    calls.length = 0;
    const res = await loadNews(["AI", "Cloud"], {}, router({ AI: ok([raw()]), Cloud: ok([raw({ url: "https://example.com/c", publishedAt: "2026-10-12T11:00:00Z" })]) }), NOW);
    expect(calls.sort()).toEqual(["/api/news?category=AI", "/api/news?category=Cloud"]);
    expect(res.status).toEqual({ kind: "fresh" });
    expect(res.articles.map((a) => a.url)).toEqual(["https://example.com/c", "https://example.com/a"]);
    expect(Object.keys(res.cache).sort()).toEqual(["AI", "Cloud"]);
  });

  it("reuses a fresh copy without asking, and asks again once it is old", async () => {
    calls.length = 0;
    const cache: NewsCache = { AI: { fetchedAt: new Date(NOW.getTime() - FRESH_MS + 60_000).toISOString(), articles: [art("old", "2026-10-12T01:00:00Z")] } };
    const a = await loadNews(["AI"], cache, router({}), NOW);
    expect(calls).toEqual([]);
    expect(a.articles.map((x) => x.title)).toEqual(["old"]);
    const stale: NewsCache = { AI: { fetchedAt: new Date(NOW.getTime() - FRESH_MS - 60_000).toISOString(), articles: [art("old", "2026-10-12T01:00:00Z")] } };
    const b = await loadNews(["AI"], stale, router({ AI: ok([raw()]) }), NOW);
    expect(calls).toEqual(["/api/news?category=AI"]);
    expect(b.articles.map((x) => x.url)).toEqual(["https://example.com/a"]);
  });

  it("offline with saved news: shows it, marked stale since the oldest copy", async () => {
    const cache: NewsCache = {
      AI: { fetchedAt: "2026-10-12T05:00:00.000Z", articles: [art("a", "2026-10-12T04:00:00Z")] },
      Cloud: { fetchedAt: "2026-10-12T07:00:00.000Z", articles: [art("c", "2026-10-12T06:00:00Z", "Cloud")] },
    };
    const res = await loadNews(["AI", "Cloud"], cache, router({ AI: "throw", Cloud: "throw" }), NOW);
    expect(res.articles).toHaveLength(2);
    expect(res.status).toEqual({ kind: "stale", since: "2026-10-12T05:00:00.000Z", code: "network" });
  });

  it("one category failing keeps the others fresh and falls back for the failed one", async () => {
    const cache: NewsCache = { Cloud: { fetchedAt: "2026-10-11T07:00:00.000Z", articles: [art("c", "2026-10-11T06:00:00Z", "Cloud")] } };
    const res = await loadNews(["AI", "Cloud"], cache, router({ AI: ok([raw()]), Cloud: fail(429) }), NOW);
    expect(res.articles).toHaveLength(2);
    expect(res.status).toMatchObject({ kind: "stale", code: "rate-limited" });
    expect(res.cache.AI?.fetchedAt).toBe(NOW.toISOString());
  });

  it("nothing saved and nothing fetched: unavailable, with the reason", async () => {
    expect((await loadNews(["AI"], {}, router({ AI: fail(503) }), NOW)).status).toEqual({ kind: "unavailable", code: "not-configured" });
    expect((await loadNews(["AI"], {}, router({ AI: "throw" }), NOW)).status).toEqual({ kind: "unavailable", code: "network" });
    expect((await loadNews(["AI"], {}, router({ AI: { ok: true, status: 200, json: async () => ({ nope: 1 }) } }), NOW)).status).toEqual({ kind: "unavailable", code: "bad-response" });
  });

  it("a successful but empty category is fresh, not an error", async () => {
    const res = await loadNews(["AI"], {}, router({ AI: ok([]) }), NOW);
    expect(res).toMatchObject({ articles: [], status: { kind: "fresh" } });
  });
});
