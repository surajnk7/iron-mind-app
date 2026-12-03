import type * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: { box: "size-10", icon: 20 },
  md: { box: "size-11", icon: 22 },
  lg: { box: "size-14", icon: 28 },
} as const;

/** Habit icons are blue-on-pale-blue (decision D2). Other tones are for stat tiles only. */
const TONES = {
  blue: "bg-brand-soft text-brand",
  green: "bg-tint-green text-tint-green-ink",
  amber: "bg-tint-amber text-tint-amber-ink",
  violet: "bg-tint-violet text-tint-violet-ink",
} as const;

export function IconCircle({
  icon: Icon,
  size = "md",
  tone = "blue",
  className,
  children,
}: {
  icon?: LucideIcon;
  size?: keyof typeof SIZES;
  tone?: keyof typeof TONES;
  className?: string;
  /** Custom glyph (e.g. the flame image) instead of a Lucide icon. */
  children?: React.ReactNode;
}) {
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full", SIZES[size].box, TONES[tone], className)}
    >
      {Icon ? <Icon size={SIZES[size].icon} strokeWidth={2} /> : children}
    </span>
  );
}
