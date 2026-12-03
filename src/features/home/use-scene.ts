"use client";

import { useEffect, useState } from "react";
import { sceneForHour, type Scene } from "@/lib/scene";

/** The header scene for the user's local hour, re-checked every minute and on returning to the app. */
export function useScene(): Scene | null {
  // null until mounted: reading the clock during prerender would bake the build time into the page
  const [hour, setHour] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setHour(new Date().getHours());
    tick();
    const id = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return hour === null ? null : sceneForHour(hour);
}
