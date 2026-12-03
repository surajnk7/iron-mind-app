import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const cardVariants = cva("rounded-lg border", {
  variants: {
    tone: {
      plain: "border-line bg-surface shadow-card",
      tint: "border-line bg-tint", // completed habit, stat tiles
      wash: "border-line bg-brand-wash", // quote / banner
      float: "border-line bg-surface shadow-float",
    },
    pad: { none: "", sm: "p-3.5", md: "p-4", lg: "p-5" },
  },
  defaultVariants: { tone: "plain", pad: "md" },
});

export function Card({
  className,
  tone,
  pad,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof cardVariants>) {
  return <div className={cn(cardVariants({ tone, pad }), className)} {...props} />;
}
