import Link from "next/link";
import { CalendarCheck, Pause, History, Info, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shortDay } from "@/features/recovery/model";
import { formatDay } from "@/features/settings/format";
import { cn } from "@/lib/utils";
import type { HomeBanner } from "./view-model";

const TONES = {
  warn: { box: "border-tint-amber-ink/25 bg-tint-amber", icon: "text-tint-amber-ink" },
  info: { box: "border-line bg-brand-wash", icon: "text-brand" },
  danger: { box: "border-danger/25 bg-danger-soft", icon: "text-danger" },
} as const;

/** One calm sentence about the state of the streak, only when something needs saying. */
export function StatusBanner({ banner, onMarkSessionDone }: { banner: HomeBanner; onMarkSessionDone?: (missedDate: string) => void }) {
  let tone: keyof typeof TONES = "info";
  let Icon = Info;
  let title = "";
  let body = "";
  switch (banner.kind) {
    case "at-risk":
      tone = "warn";
      Icon = History;
      title = "You missed yesterday";
      body =
        banner.ifRestored !== null && banner.ifNotRestored !== null
          ? `Your ${banner.streakAtStake}-day streak is on hold until midnight. Restored, it reads ${banner.ifRestored}; otherwise it restarts at ${banner.ifNotRestored}.`
          : `Your ${banner.streakAtStake}-day streak is on hold until midnight. Restoring it keeps it going.`;
      break;
    case "quota-used":
      tone = "danger";
      Icon = TriangleAlert;
      title = "Yesterday was missed";
      body = `This month's restore is already used, so your ${banner.streakAtStake}-day streak has ended. Today is a fresh start.`;
      break;
    case "paused":
      Icon = Pause;
      title = "Planned pause today";
      body = "Your streak is safe. Habits are switched off for today.";
      break;
    case "pause-tomorrow":
      Icon = Pause;
      title = "Pause scheduled for tomorrow";
      body = "Tomorrow won't count for or against your streak.";
      break;
    case "weekend-session":
      Icon = CalendarCheck;
      title = "Weekend session today";
      body = `Your restore for ${shortDay(banner.missedDate)} comes with one session on a Saturday or Sunday. Today works, and there's no penalty if it waits.`;
      break;
    case "not-started":
      Icon = Info;
      title = "Your journey starts soon";
      body = `Day one is ${formatDay(banner.startDate)}.`;
      break;
  }
  return (
    <div role={banner.kind === "at-risk" || banner.kind === "quota-used" ? "alert" : "status"} className={cn("flex gap-3 rounded-lg border p-4 text-navy", TONES[tone].box)}>
      <Icon aria-hidden size={20} className={cn("mt-0.5 shrink-0", TONES[tone].icon)} />
      <div className="min-w-0">
        <p className="text-h3 font-bold">{title}</p>
        <p className="mt-0.5 text-caption text-muted">{body}</p>
        {banner.kind === "at-risk" && (
          <Button asChild size="sm" className="mt-3">
            <Link href="/restore">Restore streak</Link>
          </Button>
        )}
        {banner.kind === "weekend-session" && onMarkSessionDone && (
          <Button size="sm" className="mt-3" onClick={() => onMarkSessionDone(banner.missedDate)}>
            Mark as done
          </Button>
        )}
      </div>
    </div>
  );
}
