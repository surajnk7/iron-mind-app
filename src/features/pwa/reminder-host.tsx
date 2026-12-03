"use client";

import { useEffect, useMemo, useRef } from "react";
import { buildHomeView } from "@/features/home/view-model";
import { readCache, writeCache } from "@/lib/local-cache";
import { useApp, useEvaluation } from "@/state/app-store";
import { STORAGE_KEYS } from "@/storage/keys";
import { dueReminder, markSent, validateLedger, type DayState } from "./reminders";

/** Don't nag someone who has only just stepped away: the app must have been out of view this long. */
export const AWAY_GRACE_MS = 10 * 60 * 1000;
const CHECK_EVERY_MS = 60 * 1000;

interface Latest {
  enabled: boolean;
  today: string;
  dayState: DayState;
  remaining: number;
}

export const REMINDER_ICON = "/art/brand/icon-192.png";

/** Shows a notification through the service worker (so tapping it opens the app), or directly when there is none. */
export async function showNotification(title: string, body: string, tag: string): Promise<void> {
  const options: NotificationOptions = { body, tag, icon: REMINDER_ICON, badge: "/art/brand/favicon-48.png", data: { url: "/" } };
  const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  if (reg) await reg.showNotification(title, options);
  else new Notification(title, options);
}

/**
 * Shows the morning and evening reminders (see reminders.ts for the rules) while the app is open or
 * running in the background. A web app with no server can't be woken when it is closed; that needs
 * Web Push (planned for V2 with a backend).
 */
export function ReminderHost() {
  const status = useApp((s) => s.status);
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const ev = useEvaluation();

  const view = useMemo(() => (ev && status === "ready" && data.user ? buildHomeView(data, ev, today) : null), [ev, status, data, today]);
  const latest = useRef<Latest | null>(null);
  useEffect(() => {
    latest.current = view ? { enabled: data.settings.notifications, today, dayState: view.dayState, remaining: view.remaining } : null;
  }, [view, data.settings.notifications, today]);

  useEffect(() => {
    let hiddenSince: number | null = document.visibilityState === "hidden" ? Date.now() : null;
    let busy = false;

    const check = async () => {
      const l = latest.current;
      if (!l || busy || hiddenSince === null || Date.now() - hiddenSince < AWAY_GRACE_MS) return;
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      const sent = readCache(STORAGE_KEYS.remindersSent, validateLedger);
      const due = dueReminder({ now: new Date(), today: l.today, enabled: l.enabled, dayState: l.dayState, remaining: l.remaining, sent });
      if (!due) return;
      busy = true;
      try {
        await showNotification(due.title, due.body, `ironmind-${due.kind}`);
        writeCache(STORAGE_KEYS.remindersSent, markSent(sent, l.today, due.kind));
      } catch {
        /* the browser refused: try again at the next check */
      } finally {
        busy = false;
      }
    };
    const onVisibility = () => {
      hiddenSince = document.visibilityState === "hidden" ? (hiddenSince ?? Date.now()) : null;
      void check();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const id = setInterval(() => void check(), CHECK_EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(id);
    };
  }, []);

  return null;
}
