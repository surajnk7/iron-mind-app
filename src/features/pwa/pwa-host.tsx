"use client";

import { useEffect } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReminderHost } from "./reminder-host";
import { applyUpdate, startPwa } from "./register";
import { usePwa } from "./pwa-store";

/**
 * Mounted once in the root layout. Registers the service worker (production only: in development a
 * cached worker would hide your edits), tracks connectivity and install state, runs reminders, and
 * shows the two notices people need: "you're offline" and "a new version is ready".
 */
export function PwaHost() {
  const online = usePwa((s) => s.online);
  const updateReady = usePwa((s) => s.updateReady);

  useEffect(() => startPwa({ registerWorker: process.env.NODE_ENV === "production" }), []);

  return (
    <>
      <ReminderHost />
      {(!online || updateReady) && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--spacing-nav)+max(12px,env(safe-area-inset-bottom))+12px)] z-40 mx-auto flex max-w-app flex-col gap-2 px-page">
          {!online && (
            <p role="status" data-testid="offline-notice" className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-line bg-surface p-3 text-caption text-navy shadow-float">
              <WifiOff aria-hidden size={16} className="mt-0.5 shrink-0 text-muted" />
              You&apos;re offline. Everything still works, and your progress is saved on this device.
            </p>
          )}
          {updateReady && (
            <div role="status" data-testid="update-notice" className="pointer-events-auto flex items-center gap-3 rounded-lg border border-line bg-surface p-3 shadow-float">
              <RefreshCw aria-hidden size={18} className="shrink-0 text-brand" />
              <p className="min-w-0 flex-1 text-caption font-semibold text-navy">A new version of Iron Mind is ready.</p>
              <Button size="sm" onClick={applyUpdate}>
                Update
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
