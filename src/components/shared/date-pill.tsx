"use client";

import { cn } from "@/lib/utils";

/** Week-strip day. `label` is the full spoken name, e.g. "Thursday 18". */
export function DatePill({
  weekday,
  day,
  label,
  selected,
  disabled,
  onSelect,
  interactive = true,
}: {
  weekday: string;
  day: number;
  label: string;
  selected: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  /** false renders a plain, non-focusable day (the Home week strip is informational). */
  interactive?: boolean;
}) {
  const classes = cn(
    "flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md border transition-colors duration-[var(--duration-fast)] ease-out-soft disabled:opacity-45",
    selected ? "border-brand bg-brand text-white shadow-cta" : "border-line bg-surface text-navy",
  );
  if (!interactive) {
    return (
      <div aria-label={label} aria-current={selected ? "date" : undefined} role="group" className={classes}>
        <span className="tnum text-h3 font-bold max-text-pill-day">{day}</span>
        <span className={cn("text-caption font-semibold max-text-pill", selected ? "text-white/90" : "text-muted")}>{weekday}</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={classes}
    >
      <span className={cn("tnum text-h3 font-bold max-text-pill-day")}>{day}</span>
      <span className={cn("text-caption font-semibold max-text-pill", selected ? "text-white/90" : "text-muted")}>{weekday}</span>
    </button>
  );
}
