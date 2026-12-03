import type * as React from "react";
import { cn } from "@/lib/utils";

const TONES = {
  brand: "bg-brand-soft text-brand", // "24% Complete"
  neutral: "bg-tint text-muted",
} as const;

export function Pill({
  tone = "brand",
  className,
  ...props
}: React.ComponentProps<"span"> & { tone?: keyof typeof TONES }) {
  return (
    <span
      className={cn("inline-flex h-7 items-center rounded-full px-3 text-caption font-semibold", TONES[tone], className)}
      {...props}
    />
  );
}
