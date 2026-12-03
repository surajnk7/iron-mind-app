"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { appStore, useApp } from "./app-store";

/** Milliseconds until the next local midnight (+1s so the new day has certainly begun). */
export function msUntilMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  return Math.max(1000, next.getTime() - now.getTime());
}

/**
 * Loads the data on the client (storage doesn't exist on the server), then keeps `today` right:
 * a timer at local midnight, and a refresh whenever the app returns to the foreground (timers are
 * throttled in background tabs and installed PWAs). Another tab changing the data re-loads it.
 */
export function AppBootstrap() {
  useEffect(() => {
    const { hydrate, refreshToday } = appStore.getState();
    hydrate();

    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        refreshToday();
        schedule();
      }, msUntilMidnight(new Date()));
    };
    schedule();

    const onVisible = () => {
      if (document.visibilityState === "visible") refreshToday();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith("ironmind_")) hydrate();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refreshToday);
    window.addEventListener("pageshow", refreshToday);
    window.addEventListener("storage", onStorage);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refreshToday);
      window.removeEventListener("pageshow", refreshToday);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return null;
}

/** Shown on every screen when saved data can't be read or written. */
export function StorageBanner() {
  const status = useApp((s) => s.status);
  const problem = useApp((s) => s.problem);
  const saveError = useApp((s) => s.saveError);
  const clear = useApp((s) => s.clearSaveError);

  if (status === "ready" && !saveError) return null;
  if (status === "loading") return null;

  const title =
    status === "corrupt"
      ? "Your saved data can't be read"
      : status === "newer-version"
        ? "Update Iron Mind to continue"
        : status === "unavailable"
          ? "Progress can't be saved here"
          : "That change wasn't saved";
  return (
    <div role="alert" className="mb-4 flex gap-3 rounded-lg border border-danger/25 bg-danger-soft p-4 text-navy">
      <TriangleAlert aria-hidden size={20} className="mt-0.5 shrink-0 text-danger" />
      <div className="min-w-0 flex-1">
        <p className="text-h3 font-bold">{title}</p>
        <p className="mt-1 text-caption text-muted">{status === "ready" ? saveError : problem}</p>
        {status === "corrupt" && (
          <Link href="/settings" className="mt-2 inline-block text-caption font-bold text-brand underline">
            Open Settings to export or restore
          </Link>
        )}
        {status === "ready" && (
          <button type="button" onClick={clear} className="mt-2 text-caption font-bold text-brand underline">
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Sends people who haven't finished onboarding to /onboarding. Settings stays reachable so a new
 * device can restore a backup instead of starting over.
 */
export function OnboardingGate() {
  const router = useRouter();
  const pathname = usePathname();
  const status = useApp((s) => s.status);
  const hasUser = useApp((s) => s.data.user !== null);
  const exempt = pathname.startsWith("/settings") || pathname.startsWith("/style-guide");
  useEffect(() => {
    if (status === "ready" && !hasUser && !exempt) router.replace("/onboarding");
  }, [status, hasUser, exempt, router]);
  return null;
}
