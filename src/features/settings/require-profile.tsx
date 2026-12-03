"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useApp } from "@/state/app-store";

/** Settings screens that edit the profile only make sense once onboarding is done and the data can be read. */
export function RequireProfile({ children }: { children: React.ReactNode }) {
  const status = useApp((s) => s.status);
  const hasUser = useApp((s) => s.data.user !== null);
  if (status === "loading") return <div aria-busy="true" aria-label="Loading" className="h-48 animate-pulse rounded-lg bg-tint" />;
  if (status !== "ready") {
    return (
      <p className="rounded-lg border border-line bg-danger-soft p-4 text-body text-navy">
        Your data can&apos;t be read right now. <Link href="/settings/backup" className="font-bold text-brand underline">Open Backup &amp; Restore</Link> to recover it.
      </p>
    );
  }
  if (!hasUser) {
    return (
      <div className="space-y-4 rounded-lg border border-line bg-surface p-5 shadow-card">
        <p className="text-body text-navy">Finish setting up Iron Mind first. These settings are for your profile.</p>
        <Button asChild size="md">
          <Link href="/onboarding">Set up Iron Mind</Link>
        </Button>
      </div>
    );
  }
  return <>{children}</>;
}
