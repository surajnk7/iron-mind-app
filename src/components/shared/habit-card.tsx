"use client";

import type { LucideIcon } from "lucide-react";
import { CheckCircle } from "@/components/ui/check-circle";
import { IconCircle } from "@/components/ui/icon-circle";
import { cn } from "@/lib/utils";

/**
 * One habit row. The whole row is the checkbox (large thumb target); the circle is visual.
 * Completed rows turn blue-tinted, exactly as in the Home reference.
 */
export function HabitCard({
  icon,
  title,
  tagline,
  done,
  disabled = false,
  onToggle,
}: {
  icon: LucideIcon;
  title: string;
  tagline?: string;
  done: boolean;
  /** Not tickable right now (e.g. a paused day). */
  disabled?: boolean;
  onToggle?: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onToggle}
      className={cn(
        "flex w-full items-center gap-3.5 rounded-lg border border-line p-3.5 text-left transition-colors duration-[var(--duration-base)] ease-out-soft",
        disabled ? "cursor-not-allowed opacity-60" : "active:scale-[0.99]",
        done ? "bg-tint" : "bg-surface shadow-card",
      )}
    >
      <IconCircle icon={icon} size="md" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-h3 font-bold text-navy">{title}</span>
        {tagline && <span className="block truncate text-caption text-muted">{tagline}</span>}
      </span>
      <CheckCircle checked={done} />
    </button>
  );
}
