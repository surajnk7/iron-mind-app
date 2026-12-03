/**
 * Tech news (spec 3.12, 9.8). The browser never sees an API key: it asks our own `/api/news` route,
 * which asks GNews. This file is the shared, pure part: the categories, what an article is, parsing
 * and validating what comes back, merging categories into one feed, and the offline cache.
 * Everything takes injectable `fetch` and `now`, and every failure resolves to a typed result.
 */
import { NEWS_CATEGORIES, type NewsCategory } from "@/storage/schema";

export { NEWS_CATEGORIES, type NewsCategory };

/** Names shown on screen (the stored keys are the spec's short forms). */
export const CATEGORY_LABELS: Record<NewsCategory, string> = {
  AI: "Artificial Intelligence",
  Cybersecurity: "Cybersecurity",
  Programming: "Programming",
  Cloud: "Cloud Computing",
  Startups: "Startups",
};

export const isNewsCategory = (v: unknown): v is NewsCategory => NEWS_CATEGORIES.includes(v as NewsCategory);

export interface Article {
  /** The article's own link: unique, and what we dedupe on. */
  id: string;
  title: string;
  /** https URL of the original article. */
  url: string;
  /** https URL of a picture, or null. */
  image: string | null;
  source: string;
  /** ISO timestamp. */
  publishedAt: string;
  category: NewsCategory;
}

export type NewsErrorCode = "not-configured" | "rate-limited" | "upstream" | "network" | "bad-response";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** Only real web links: a feed must never be able to smuggle in `javascript:` or `data:` URLs. */
export function safeHttpsUrl(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 2048) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

const clean = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);

/** One article from an untrusted object, or null when it can't be shown honestly. */
export function toArticle(raw: unknown, category: NewsCategory): Article | null {
  if (!isObj(raw)) return null;
  const url = safeHttpsUrl(raw.url);
  const title = typeof raw.title === "string" ? clean(raw.title, 200) : "";
  const when = typeof raw.publishedAt === "string" ? Date.parse(raw.publishedAt) : NaN;
  if (!url || !title || Number.isNaN(when)) return null;
  const src = isObj(raw.source) && typeof raw.source.name === "string" ? clean(raw.source.name, 60) : "";
  return {
    id: url,
    title,
    url,
    image: safeHttpsUrl(raw.image),
    source: src || new URL(url).hostname.replace(/^www\./, ""),
    publishedAt: new Date(when).toISOString(),
    category,
  };
}

/** The `articles` array of a GNews-shaped body (or of our own route's reply), validated item by item. */
export function parseArticles(body: unknown, category: NewsCategory): Article[] | null {
  if (!isObj(body) || !Array.isArray(body.articles)) return null;
  const seen = new Set<string>();
  const out: Article[] = [];
  for (const raw of body.articles) {
    const a = toArticle(raw, category);
    if (a && !seen.has(a.id)) {
      seen.add(a.id);
      out.push(a);
    }
  }
  return out;
}

/** Newest first; the same story in two categories appears once (under the first category that has it). */
export function mergeFeed(groups: readonly (readonly Article[])[]): Article[] {
  const byId = new Map<string, Article>();
  for (const g of groups) for (const a of g) if (!byId.has(a.id)) byId.set(a.id, a);
  return [...byId.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id));
}

export function countByCategory(articles: readonly Article[]): Record<NewsCategory, number> {
  const counts = Object.fromEntries(NEWS_CATEGORIES.map((c) => [c, 0])) as Record<NewsCategory, number>;
  for (const a of articles) counts[a.category] += 1;
  return counts;
}

/** "just now", "5m ago", "3h ago", "2d ago", or the date once it is a week old. */
export function timeAgo(iso: string, now: Date): string {
  const ms = now.getTime() - Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/* ------------------------------------------------------------------ the offline cache */

/** How long a category's articles are reused without asking again (matches the server's cache). */
export const FRESH_MS = 2 * 60 * 60 * 1000;
/** Beyond this the saved copy is dropped rather than shown as news. */
export const KEEP_MS = 3 * 24 * 60 * 60 * 1000;

export interface CategoryEntry {
  fetchedAt: string;
  articles: Article[];
}
export type NewsCache = Partial<Record<NewsCategory, CategoryEntry>>;

/** Validates whatever was in storage; anything unexpected is simply dropped. */
export function validateCache(raw: unknown, now: Date): NewsCache | null {
  if (!isObj(raw)) return null;
  const out: NewsCache = {};
  for (const c of NEWS_CATEGORIES) {
    const e = raw[c];
    if (!isObj(e) || typeof e.fetchedAt !== "string") continue;
    const at = Date.parse(e.fetchedAt);
    if (Number.isNaN(at) || now.getTime() - at > KEEP_MS || at > now.getTime() + 60_000) continue;
    const articles = parseArticles({ articles: e.articles }, c);
    if (articles) out[c] = { fetchedAt: new Date(at).toISOString(), articles };
  }
  return out;
}

export type NewsStatus =
  | { kind: "fresh" }
  /** Some or all categories could not be refreshed; `since` is the oldest saved copy shown. */
  | { kind: "stale"; since: string; code: NewsErrorCode }
  /** Nothing to show and nothing could be fetched. */
  | { kind: "unavailable"; code: NewsErrorCode };

export interface NewsResult {
  articles: Article[];
  cache: NewsCache;
  status: NewsStatus;
}

export type Fetch = (input: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

async function fetchCategory(category: NewsCategory, fetchFn: Fetch, signal?: AbortSignal): Promise<{ ok: true; articles: Article[] } | { ok: false; code: NewsErrorCode }> {
  try {
    const res = await fetchFn(`/api/news?category=${encodeURIComponent(category)}`, { signal });
    if (!res.ok) {
      const code: NewsErrorCode = res.status === 503 ? "not-configured" : res.status === 429 ? "rate-limited" : "upstream";
      return { ok: false, code };
    }
    const articles = parseArticles(await res.json(), category);
    return articles ? { ok: true, articles } : { ok: false, code: "bad-response" };
  } catch {
    return { ok: false, code: "network" };
  }
}

/**
 * The feed for the enabled categories: fresh saved copies are reused, the rest are fetched in
 * parallel, and a category that fails falls back to its saved copy. Never throws.
 */
export async function loadNews(categories: readonly NewsCategory[], cache: NewsCache, fetchFn: Fetch, now: Date, signal?: AbortSignal): Promise<NewsResult> {
  const next: NewsCache = { ...cache };
  let failure: NewsErrorCode | null = null;
  let oldestStale: string | null = null;

  await Promise.all(
    categories.map(async (c) => {
      const hit = cache[c];
      if (hit && now.getTime() - Date.parse(hit.fetchedAt) < FRESH_MS) return;
      const res = await fetchCategory(c, fetchFn, signal);
      if (res.ok) {
        next[c] = { fetchedAt: now.toISOString(), articles: res.articles };
      } else {
        failure = failure ?? res.code;
        if (hit && (oldestStale === null || hit.fetchedAt < oldestStale)) oldestStale = hit.fetchedAt;
      }
    }),
  );

  const articles = mergeFeed(categories.flatMap((c) => (next[c] ? [next[c].articles] : [])));
  let status: NewsStatus = { kind: "fresh" };
  if (failure !== null) {
    status = articles.length > 0 && oldestStale !== null ? { kind: "stale", since: oldestStale, code: failure } : articles.length === 0 ? { kind: "unavailable", code: failure } : { kind: "fresh" };
  }
  return { articles, cache: next, status };
}
