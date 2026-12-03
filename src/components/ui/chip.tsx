"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Single-select reason chip (Pause / Restore). Use inside role="radiogroup".
 * Selected state = outline + check bubble + bolder weight, so it is not colour-only.
 */
export function Chip({
  selected,
  onSelect,
  children,
  className,
}: {
  selected: boolean;
  onSelect?: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "inline-flex h-11 items-center gap-2 rounded-full border px-4 text-body transition-colors duration-[var(--duration-fast)]",
        selected ? "border-brand bg-surface font-bold text-navy" : "border-line bg-surface font-semibold text-muted",
        className,
      )}
    >
      {selected && (
        <span aria-hidden className="grid size-5 place-items-center rounded-full bg-brand text-white">
          <Check size={12} strokeWidth={3.4} />
        </span>
      )}
      {children}
    </button>
  );
}
