import { cacheLife } from "next/cache";
import { fetchGNews } from "@/services/gnews";
import type { Article, NewsCategory } from "@/services/news";

/**
 * One category's articles, cached on the server for two hours and shared by every visitor, so the
 * GNews daily quota is spent per category, not per user. A thrown error is never cached.
 */
export async function loadCategory(category: NewsCategory): Promise<Article[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 2 * 60 * 60, expire: 24 * 60 * 60 });
  return fetchGNews(category, process.env.GNEWS_API_KEY, (u) => fetch(u));
}
