"use client";

import { useState, useSyncExternalStore } from "react";
import { Bell } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { showNotification } from "@/features/pwa/reminder-host";
import { appStore, useApp } from "@/state/app-store";

type Permission = NotificationPermission | "unsupported" | "unknown";

const subscribe = () => () => {};
/** The browser's notification permission, read only on the client (never while prerendering). */
function usePermission(): Permission {
  return useSyncExternalStore(
    subscribe,
    () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission),
    () => "unknown",
  );
}

const KINDS = [
  ["Morning reminder", "Around 8 am, if you haven't started: \"Keep the streak alive today.\""],
  ["Evening reminder", "Around 7 pm, if today's streak isn't secured yet."],
] as const;

/** Settings > Notifications. Saves the preference; asks the browser for permission when turning on. */
export function NotificationSettings() {
  const on = useApp((s) => s.data.settings.notifications);
  const permission = usePermission();
  const [notice, setNotice] = useState<string | null>(null);

  const toggle = async (next: boolean) => {
    setNotice(null);
    if (!next) {
      appStore.getState().updateSettings({ notifications: false });
      return;
    }
    if (typeof Notification === "undefined") {
      appStore.getState().updateSettings({ notifications: false });
      setNotice("This browser doesn't support notifications here. You can still use Iron Mind every day.");
      return;
    }
    const result = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    appStore.getState().updateSettings({ notifications: result === "granted" });
    if (result !== "granted") setNotice("Notifications are blocked in your browser settings. Allow them there, then turn this on again.");
  };

  const blocked = permission === "denied" || permission === "unsupported";

  return (
    <Card pad="lg" className="space-y-5">
      <div className="flex items-center gap-3">
        <IconCircle icon={Bell} />
        <div className="min-w-0 flex-1">
          <p id="notif-label" className="text-h3 font-bold text-navy">
            Reminders
          </p>
          <p id="notif-desc" className="text-caption text-muted">
            {on ? "On" : "Off"}
          </p>
        </div>
        <Switch checked={on} onChange={(v) => void toggle(v)} aria-labelledby="notif-label" aria-describedby="notif-desc" disabled={permission === "unknown"} />
      </div>

      <div role="status" aria-live="polite" className="empty:hidden">
        {notice ? (
          <p className="rounded-md bg-tint p-3 text-caption text-navy">{notice}</p>
        ) : on && blocked ? (
          <p className="rounded-md bg-tint p-3 text-caption text-navy">Reminders are on, but this browser isn&apos;t allowing notifications. Allow them in your browser settings.</p>
        ) : null}
      </div>

      <div className="space-y-3 border-t border-line pt-4">
        <h2 className="text-h3 font-bold text-navy">When you&apos;ll hear from us</h2>
        <ul className="space-y-2.5">
          {KINDS.map(([title, body]) => (
            <li key={title}>
              <p className="text-body font-semibold text-navy">{title}</p>
              <p className="text-caption text-muted">{body}</p>
            </li>
          ))}
        </ul>
        <p className="text-caption text-muted">
          Reminders appear while Iron Mind is open or running in the background on this device, and only on a day you still have habits to do. Installing it to your home screen helps keep it running.
        </p>
        {on && permission === "granted" && (
          <Button size="sm" variant="secondary" onClick={() => void showNotification("Iron Mind", "Reminders are on. Keep the streak alive today.", "ironmind-test")}>
            Show a test reminder
          </Button>
        )}
      </div>
    </Card>
  );
}
