"use client";

import { useEffect, useState } from "react";
import { readCache, writeCache } from "@/lib/local-cache";
import { STORAGE_KEYS } from "@/storage/keys";
import { fetchWeather, validateSavedWeather, type Weather } from "./weather";

const TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; weather: Weather }>();

/**
 * Current weather for a coordinate, or null (disabled, or never loaded). Reused for 30 minutes, then
 * refreshed when the app returns to the foreground. The last reading is also kept on the device for
 * up to 3 hours, so a cold start with no connection still shows a recent temperature.
 */
export function useWeather(enabled: boolean, lat: number | null, lon: number | null): Weather | null {
  const key = lat !== null && lon !== null ? `${lat.toFixed(3)},${lon.toFixed(3)}` : null;
  const [fetched, setFetched] = useState<{ key: string; weather: Weather } | null>(null);

  useEffect(() => {
    if (!enabled || key === null || lat === null || lon === null) return;
    const ctl = new AbortController();
    const saved = () => readCache(STORAGE_KEYS.weatherCache, (raw) => validateSavedWeather(raw, key, Date.now()));
    const load = async () => {
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < TTL_MS) {
        setFetched({ key, weather: hit.weather });
        return;
      }
      const fallback = () => {
        const s = saved();
        if (s) setFetched({ key, weather: s.weather });
      };
      if (typeof navigator !== "undefined" && navigator.onLine === false) return fallback();
      const res = await fetchWeather(lat, lon, (u, i) => fetch(u, i), ctl.signal);
      if (ctl.signal.aborted) return;
      if (res.ok) {
        const at = Date.now();
        cache.set(key, { at, weather: res.weather });
        writeCache(STORAGE_KEYS.weatherCache, { key, at, weather: res.weather });
        setFetched({ key, weather: res.weather });
      } else fallback();
    };
    void load();
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      ctl.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, key, lat, lon]);

  return enabled && fetched && fetched.key === key ? fetched.weather : null;
}
