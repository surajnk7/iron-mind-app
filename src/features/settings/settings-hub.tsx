"use client";

import { useMemo } from "react";
import { Bell, DatabaseBackup, LifeBuoy, ListChecks, MapPin, UserRound } from "lucide-react";
import { MountainArt } from "@/features/challenge/art";
import { buildRecoveryView } from "@/features/recovery/model";
import { useApp, useEvaluation } from "@/state/app-store";
import { activeOn } from "@/domain/habits";
import { addDays } from "@/domain/dates";
import { plural } from "./format";
import { InstallRow } from "@/features/pwa/install-row";
import { SettingsRow } from "./settings-row";

/** The Settings list (spec 5.15: Notifications, Weather, Profile, Habit Management) plus Recovery Tools and Backup. */
export function SettingsHub() {
  const status = useApp((s) => s.status);
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const ev = useEvaluation();
  const onboarded = status === "ready" && data.user !== null;
  const loading = status === "loading";

  const recovery = useMemo(() => (ev && onboarded ? buildRecoveryView(data, ev, today) : null), [ev, onboarded, data, today]);
  const settings = data.settings;
  const habitCount = onboarded ? activeOn(data.habits, addDays(today, 1)).length : 0;
  const name = data.user?.name ?? "";

  return (
    <div className="space-y-6">
      {loading && <ProfilePlaceholder />}
      {onboarded && (
        <div className="flex items-center gap-4" data-testid="settings-profile">
          <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-full bg-brand-soft text-h1 font-extrabold text-brand">
            {name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-h2 font-bold text-navy">{name}</p>
            <p className="text-caption text-muted">Keep going, you got this!</p>
          </div>
        </div>
      )}

      <ul className="space-y-2.5" aria-label="Settings" aria-busy={loading}>
        {loading && Array.from({ length: PLACEHOLDER_ROWS }, (_, i) => <RowPlaceholder key={i} />)}
        {onboarded && (
          <>
            <SettingsRow href="/settings/profile" icon={UserRound} title="Profile" sub={name} />
            <SettingsRow href="/settings/notifications" icon={Bell} title="Notifications" sub={settings.notifications ? "On" : "Off"} />
            <SettingsRow href="/settings/habits" icon={ListChecks} title="Habits" sub={plural(habitCount, "habit")} />
            <SettingsRow href="/settings/location" icon={MapPin} title="Location & Weather" sub={settings.weather && settings.location ? settings.location : "Not set"} />
            <SettingsRow
              href="/settings/recovery"
              icon={LifeBuoy}
              title="Recovery Tools"
              sub={recovery ? `Restore: ${recovery.restore.quota.available}/${recovery.restore.quota.limit}  ·  Pause: ${recovery.pause.quota.available}/${recovery.pause.quota.limit}` : undefined}
            />
          </>
        )}
        <InstallRow />
        <SettingsRow href="/settings/backup" icon={DatabaseBackup} title="Backup & Restore" sub="Export, restore or erase your data" />
      </ul>

      <div className="relative overflow-hidden rounded-lg border border-line bg-brand-wash p-5">
        <p className="text-body text-muted">Discipline today.</p>
        <p className="text-h3 font-bold text-brand">Freedom tomorrow.</p>
        <MountainArt className="absolute -bottom-1 right-0 h-24 w-36" />
      </div>
    </div>
  );
}

/** Rows and profile shown for an onboarded person. The placeholders hold their exact space while saved data loads, so nothing below jumps. */
const PLACEHOLDER_ROWS = 5;

function ProfilePlaceholder() {
  return (
    <div aria-hidden className="flex h-16 items-center gap-4">
      <span className="size-16 shrink-0 rounded-full bg-tint" />
      <span className="h-12 w-40 rounded-md bg-tint" />
    </div>
  );
}

function RowPlaceholder() {
  return <li aria-hidden className="h-[70px] rounded-lg border border-line bg-tint/60" />;
}
