"use client";

import { useCallback, useEffect, useState } from "react";
import { readCache, writeCache } from "@/lib/local-cache";
import { loadNews, mergeFeed, validateCache, type NewsCategory, type NewsResult } from "@/services/news";
import { STORAGE_KEYS } from "@/storage/keys";

export interface NewsState {
  /** The first answer (saved copy or network) has not arrived yet. */
  loading: boolean;
  /** A refresh is running (saved news may already be on screen). */
  refreshing: boolean;
  result: NewsResult | null;
  /** The time the screen last got an answer: "3h ago" labels are measured from it (never read while prerendering). */
  asOf: Date | null;
  retry: () => void;
}

/**
 * The feed for the enabled categories. Saved news shows immediately, then the network is asked for
 * anything older than two hours; a failure keeps what is saved. Re-checks when the app returns to
 * the foreground, and on `retry`.
 */
export function useNews(categories: readonly NewsCategory[]): NewsState {
  const key = categories.join(",");
  const [state, setState] = useState<{ key: string; result: NewsResult | null; asOf: Date | null; refreshing: boolean }>({ key: "", result: null, asOf: null, refreshing: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const enabled = key === "" ? [] : (key.split(",") as NewsCategory[]);
    const ctl = new AbortController();
    const run = async () => {
      const now = new Date();
      const cache = readCache(STORAGE_KEYS.newsCache, (raw) => validateCache(raw, now)) ?? {};
      // Saved news first, so the screen is useful at once (and offline).
      const saved = mergeFeed(enabled.flatMap((c) => (cache[c] ? [cache[c].articles] : [])));
      if (saved.length > 0) setState({ key, result: { articles: saved, cache, status: { kind: "fresh" } }, asOf: now, refreshing: true });
      else setState((s) => ({ ...s, key, refreshing: true }));
      const result = await loadNews(enabled, cache, (u, i) => fetch(u, i), now, ctl.signal);
      if (ctl.signal.aborted) return;
      writeCache(STORAGE_KEYS.newsCache, result.cache);
      setState({ key, result, asOf: new Date(), refreshing: false });
    };
    void run();
    const onVisible = () => document.visibilityState === "visible" && void run();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      ctl.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const current = state.key === key;
  return { loading: !current || state.result === null, refreshing: current && state.refreshing, result: current ? state.result : null, asOf: current ? state.asOf : null, retry };
}
