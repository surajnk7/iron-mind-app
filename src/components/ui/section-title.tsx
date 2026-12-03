import type * as React from "react";
import { cn } from "@/lib/utils";

export function SectionTitle({
  children,
  meta,
  className,
  as: Tag = "h2",
}: {
  children: React.ReactNode;
  /** Right-aligned secondary text, e.g. "3 / 4 completed". */
  meta?: React.ReactNode;
  className?: string;
  as?: "h1" | "h2" | "h3";
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", className)}>
      <Tag className="text-h2 font-bold text-navy">{children}</Tag>
      {meta && <span className="tnum text-caption font-medium text-muted">{meta}</span>}
    </div>
  );
}
