import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** Pill buttons. Primary carries the blue glow seen on every reference CTA. */
export const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-2 rounded-full text-center font-bold transition-[transform,background-color,box-shadow] duration-[var(--duration-fast)] ease-out-soft active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        primary: "bg-brand text-white shadow-cta hover:bg-brand-strong",
        secondary: "border border-line-strong bg-surface text-brand hover:bg-brand-wash",
        ghost: "text-brand hover:bg-brand-soft",
        danger: "bg-danger text-white hover:bg-danger/90",
      },
      size: {
        lg: "min-h-14 px-6 py-2 text-h3", // 56: primary CTAs ("Continue Journey"); grows when text is enlarged
        md: "min-h-12 px-5 py-1.5 text-body",
        sm: "min-h-11 px-4 py-1 text-caption", // 44 = minimum touch target
      },
    },
    defaultVariants: { variant: "primary", size: "lg" },
  },
);

export interface ButtonProps
  extends React.ComponentProps<"button">,
    VariantProps<typeof buttonVariants> {
  /** Render the child element instead of a <button> (e.g. a Next <Link>). */
  asChild?: boolean;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  leadingIcon,
  trailingIcon,
  children,
  type,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) {
    return (
      <Slot className={classes} {...(props as React.ComponentProps<typeof Slot>)}>
        {children}
      </Slot>
    );
  }
  return (
    <button type={type ?? "button"} className={classes} {...props}>
      {leadingIcon}
      {children}
      {trailingIcon}
    </button>
  );
}
