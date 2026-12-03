import { cn } from "@/lib/utils";

export type HeatLevel = 0 | 1 | 2 | 3 | 4;

const LEVEL: Record<HeatLevel, string> = {
  0: "border border-line bg-heat-0 text-navy",
  1: "bg-heat-1 text-navy",
  2: "bg-heat-2 text-navy",
  3: "bg-heat-3 text-navy",
  4: "bg-heat-4 text-white",
};

/**
 * Calendar day. Intensity is never colour-only: callers pass an aria-label with the
 * count (e.g. "Sept 18, 3 of 4 habits"), and the number is always visible.
 */
export function HeatCell({
  level,
  today,
  children,
  label,
}: {
  level: HeatLevel;
  today?: boolean;
  children: React.ReactNode;
  label?: string;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "tnum grid size-10 place-items-center rounded-full text-caption font-bold",
        LEVEL[level],
        today && "ring-2 ring-brand ring-offset-2 ring-offset-surface",
      )}
    >
      {children}
    </span>
  );
}
