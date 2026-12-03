import { Check, Pause, RotateCcw, X } from "lucide-react";
import { HABIT_ICON_COMPONENTS } from "@/components/shared/habit-icons";
import { IconCircle } from "@/components/ui/icon-circle";
import { formatDay } from "@/features/settings/format";
import { cn } from "@/lib/utils";
import { dayLabel, type DayDetail, type HabitMark } from "./model";

const MARK: Record<HabitMark, { text: string; node: React.ReactNode; tone: string }> = {
  done: { text: "Completed", node: <Check aria-hidden size={18} strokeWidth={3} />, tone: "text-brand" },
  missed: { text: "Missed", node: <X aria-hidden size={18} strokeWidth={2.6} />, tone: "text-muted" },
  pending: { text: "Not yet", node: <span aria-hidden className="text-caption">Not yet</span>, tone: "text-muted" },
  paused: { text: "Paused", node: <span aria-hidden>–</span>, tone: "text-faint" },
};

/** "3 / 4 Completed", or nothing for days that have no count (paused, restored, no data). */
export function completedLabel(d: DayDetail): string | null {
  return d.state === "none" || d.state === "paused" || d.state === "restored" ? null : `${d.completed} / ${d.total} Completed`;
}

function Note({ icon: Icon, children, tone = "tint" }: { icon: typeof Pause; children: React.ReactNode; tone?: "tint" | "amber" }) {
  return (
    <p className={cn("flex items-start gap-2 rounded-md p-3 text-caption text-navy", tone === "amber" ? "bg-tint-amber" : "bg-tint")}>
      <Icon aria-hidden size={16} className="mt-0.5 shrink-0 text-brand" />
      <span>{children}</span>
    </p>
  );
}

/**
 * What the spec asks a selected date to show (3.8 / 5.14): completed habits, missed habits,
 * restore usage and pause usage.
 */
export function DayDetailBody({ detail }: { detail: DayDetail }) {
  const { restored, restoreUsedHere, pause } = detail;
  return (
    <div className="space-y-3">
      {detail.state === "none" ? (
        <p className="text-body text-muted">Nothing recorded for this day.</p>
      ) : (
        <ul className="divide-y divide-line" aria-label="Habits">
          {detail.habits.map((h) => (
            <li key={h.id} className="flex items-center gap-3 py-2.5">
              <IconCircle icon={HABIT_ICON_COMPONENTS[h.icon]} size="sm" className="size-8" />
              <span className="min-w-0 flex-1 truncate text-body font-medium text-navy">{h.name}</span>
              <span className={cn("shrink-0", MARK[h.mark].tone)}>
                {MARK[h.mark].node}
                <span className="sr-only">{MARK[h.mark].text}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {detail.state === "at-risk" && <Note icon={RotateCcw} tone="amber">Missed. The streak is on hold until midnight, and a restore is still possible.</Note>}
      {pause && <Note icon={Pause}>Planned pause ({pause.reason}). The streak and challenge were frozen for the day.</Note>}
      {restored && (
        <Note icon={RotateCcw}>
          Restored on {formatDay(restored.usedOn)} ({restored.reason}).{" "}
          {restored.compensation.completedOn ? `Weekend session done on ${formatDay(restored.compensation.completedOn)}.` : "Weekend session still to do: any Saturday or Sunday."}
        </Note>
      )}
      {restoreUsedHere && (
        <Note icon={RotateCcw}>
          Restore used on this day for {dayLabel(restoreUsedHere.missedDate)} ({restoreUsedHere.reason}).
        </Note>
      )}
    </div>
  );
}
