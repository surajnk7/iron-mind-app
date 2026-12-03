/**
 * GNews search (spec 9.8). Server side only: this is the one place that holds the API key.
 * Free plan: 100 requests a day, 10 articles each, content truncated, ~12 hour delay, which is why
 * the route caches each category for two hours (5 categories * 12 refreshes = 60 requests a day).
 */
import { parseArticles, type Article, type NewsCategory, type NewsErrorCode } from "./news";

/** GNews query syntax: quoted phrases and OR (max 200 characters). */
export const CATEGORY_QUERIES: Record<NewsCategory, string> = {
  AI: '"artificial intelligence" OR "machine learning" OR OpenAI OR LLM',
  Cybersecurity: 'cybersecurity OR ransomware OR "data breach" OR vulnerability',
  Programming: 'programming OR "open source" OR "software developer" OR GitHub',
  Cloud: '"cloud computing" OR AWS OR Azure OR "Google Cloud"',
  Startups: 'startup OR "venture capital" OR "funding round"',
};

export const MAX_ARTICLES = 10;

export function gnewsUrl(category: NewsCategory, apiKey: string): string {
  const p = new URLSearchParams({ q: CATEGORY_QUERIES[category], lang: "en", max: String(MAX_ARTICLES), sortby: "publishedAt", nullable: "image", in: "title,description", apikey: apiKey });
  return `https://gnews.io/api/v4/search?${p.toString()}`;
}

export class NewsError extends Error {
  constructor(public code: NewsErrorCode) {
    super(code);
  }
}

type FetchLike = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** Articles for one category, or a NewsError (never a half-valid value, so failures are never cached). */
export async function fetchGNews(category: NewsCategory, apiKey: string | undefined, fetchFn: FetchLike): Promise<Article[]> {
  if (!apiKey) throw new NewsError("not-configured");
  let res;
  try {
    res = await fetchFn(gnewsUrl(category, apiKey));
  } catch {
    throw new NewsError("upstream");
  }
  if (res.status === 401) throw new NewsError("not-configured"); // key rejected
  if (res.status === 403 || res.status === 429) throw new NewsError("rate-limited"); // daily quota
  if (!res.ok) throw new NewsError("upstream");
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new NewsError("bad-response");
  }
  const articles = parseArticles(body, category);
  if (!articles) throw new NewsError("bad-response");
  return articles;
}
