import type { NextRequest } from "next/server";
import { isNewsCategory, type NewsErrorCode } from "@/services/news";
import { loadCategory } from "./load-category";

const CODES: readonly NewsErrorCode[] = ["not-configured", "rate-limited", "upstream", "network", "bad-response"];
const STATUS: Partial<Record<NewsErrorCode, number>> = { "not-configured": 503, "rate-limited": 429 };

const fail = (code: NewsErrorCode) => Response.json({ ok: false, code }, { status: STATUS[code] ?? 502, headers: { "Cache-Control": "no-store" } });

/** GET /api/news?category=AI|Cybersecurity|Programming|Cloud|Startups -> { ok, category, articles } */
export async function GET(request: NextRequest) {
  const category = request.nextUrl.searchParams.get("category");
  if (!isNewsCategory(category)) return Response.json({ ok: false, code: "bad-category" }, { status: 400 });
  if (!process.env.GNEWS_API_KEY) return fail("not-configured");
  try {
    const articles = await loadCategory(category);
    return Response.json({ ok: true, category, articles }, { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" } });
  } catch (e) {
    // Errors lose their class crossing the cache boundary, but keep their message (which is the code).
    const code = e instanceof Error ? CODES.find((c) => c === e.message) : undefined;
    return fail(code ?? "upstream");
  }
}
