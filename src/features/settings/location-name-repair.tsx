"use client";

import { useEffect } from "react";
import { appStore, useApp } from "@/state/app-store";
import { isPlaceholderPlaceName, reverseGeocode } from "@/services/weather";

/**
 * Replaces a stand-in place name with the real city or locality. Covers places saved by device
 * location before names were looked up ("Current location"), and ones saved while offline (shown as
 * coordinates). Tries when the app opens and again when the connection returns; changes nothing if
 * the lookup finds no name or the person has since picked another place.
 */
export function LocationNameRepair() {
  const ready = useApp((s) => s.status === "ready");
  const location = useApp((s) => s.data.settings.location);
  const lat = useApp((s) => s.data.settings.latitude);
  const lon = useApp((s) => s.data.settings.longitude);
  const needed = ready && isPlaceholderPlaceName(location) && lat !== null && lon !== null;

  useEffect(() => {
    if (!needed || lat === null || lon === null) return;
    let cancelled = false;
    const ctl = new AbortController();
    const attempt = async () => {
      const res = await reverseGeocode(lat, lon, (u, i) => fetch(u, i), ctl.signal);
      if (cancelled || !res.ok) return;
      const now = appStore.getState().data.settings;
      if (now.latitude === lat && now.longitude === lon && isPlaceholderPlaceName(now.location)) appStore.getState().updateSettings({ location: res.place.name });
    };
    if (navigator.onLine !== false) void attempt();
    const onOnline = () => void attempt();
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      ctl.abort();
      window.removeEventListener("online", onOnline);
    };
  }, [needed, lat, lon]);

  return null;
}
