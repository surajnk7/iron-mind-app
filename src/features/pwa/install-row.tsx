"use client";

import { useState } from "react";
import { ChevronRight, Download, Share, SquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/dialog";
import { IconCircle } from "@/components/ui/icon-circle";
import { pwaStore, usePwa } from "./pwa-store";

/**
 * "Install Iron Mind" on the Settings list, only when installing is possible: a browser that offers the
 * install prompt, or iPhone/iPad Safari (which shows how to Add to Home Screen). Hidden once installed.
 */
export function InstallRow() {
  const installEvent = usePwa((s) => s.installEvent);
  const standalone = usePwa((s) => s.standalone);
  const ios = usePwa((s) => s.ios);
  const offlineReady = usePwa((s) => s.offlineReady);
  const [steps, setSteps] = useState(false);

  if (standalone || (!installEvent && !ios)) return null;

  const onClick = async () => {
    if (installEvent) {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === "accepted") pwaStore.setState({ installEvent: null });
    } else setSteps(true);
  };

  return (
    <li>
      <button type="button" data-testid="install-row" onClick={() => void onClick()} className="flex min-h-[64px] w-full items-center gap-3.5 rounded-lg border border-line bg-surface p-3.5 text-left shadow-card transition-colors hover:bg-brand-wash">
        <IconCircle icon={Download} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block text-h3 font-bold text-navy">Install Iron Mind</span>
          <span className="block truncate text-caption text-muted">{offlineReady ? "Add it to your home screen. Works offline." : "Add it to your home screen."}</span>
        </span>
        <ChevronRight aria-hidden size={20} className="shrink-0 text-muted" />
      </button>
      <Sheet open={steps} onClose={() => setSteps(false)} title="Add to Home Screen" description="Safari on iPhone and iPad installs apps from the Share menu." footer={<Button size="md" className="w-full" onClick={() => setSteps(false)}>Got it</Button>}>
        <ol className="space-y-3 text-body text-navy">
          <li className="flex items-center gap-3">
            <Share aria-hidden size={20} className="shrink-0 text-brand" />
            <span>Tap the Share button in Safari&apos;s toolbar.</span>
          </li>
          <li className="flex items-center gap-3">
            <SquarePlus aria-hidden size={20} className="shrink-0 text-brand" />
            <span>Choose &ldquo;Add to Home Screen&rdquo;, then tap Add.</span>
          </li>
        </ol>
      </Sheet>
    </li>
  );
}
