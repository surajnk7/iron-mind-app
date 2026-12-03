import { describe, expect, it } from "vitest";
import { CATEGORY_QUERIES, NewsError, fetchGNews, gnewsUrl } from "./gnews";
import { NEWS_CATEGORIES } from "./news";

const body = { totalArticles: 1, articles: [{ title: "T", url: "https://a.com/x", image: null, publishedAt: "2026-10-12T09:00:00Z", source: { name: "S" } }] };
const reply = (status: number, json: unknown = body) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => json });

describe("gnewsUrl", () => {
  it("asks for the newest English articles, images optional, and escapes the query", () => {
    const u = new URL(gnewsUrl("AI", "KEY123"));
    expect(u.origin + u.pathname).toBe("https://gnews.io/api/v4/search");
    expect(u.searchParams.get("q")).toBe(CATEGORY_QUERIES.AI);
    expect(u.searchParams.get("lang")).toBe("en");
    expect(u.searchParams.get("max")).toBe("10");
    expect(u.searchParams.get("sortby")).toBe("publishedAt");
    expect(u.searchParams.get("nullable")).toBe("image");
    expect(u.searchParams.get("apikey")).toBe("KEY123");
  });
  it("every category has a query within GNews's 200-character limit", () => {
    for (const c of NEWS_CATEGORIES) expect(CATEGORY_QUERIES[c].length).toBeLessThanOrEqual(200);
  });
});

describe("fetchGNews", () => {
  it("returns validated articles", async () => {
    expect(await fetchGNews("AI", "k", reply(200))).toHaveLength(1);
  });
  it("maps failures to typed errors (never returns partial data)", async () => {
    const code = async (p: Promise<unknown>) => p.then(() => "no error", (e) => (e instanceof NewsError ? e.code : "other"));
    expect(await code(fetchGNews("AI", undefined, reply(200)))).toBe("not-configured");
    expect(await code(fetchGNews("AI", "k", reply(401)))).toBe("not-configured");
    expect(await code(fetchGNews("AI", "k", reply(403)))).toBe("rate-limited");
    expect(await code(fetchGNews("AI", "k", reply(429)))).toBe("rate-limited");
    expect(await code(fetchGNews("AI", "k", reply(500)))).toBe("upstream");
    expect(await code(fetchGNews("AI", "k", async () => { throw new Error("down"); }))).toBe("upstream");
    expect(await code(fetchGNews("AI", "k", reply(200, { oops: true })))).toBe("bad-response");
    expect(await code(fetchGNews("AI", "k", async () => ({ ok: true, status: 200, json: async () => { throw new Error("bad json"); } })))).toBe("bad-response");
  });
});
