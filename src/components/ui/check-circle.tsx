import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Visual only. The enclosing control owns role/aria-checked. */
export function CheckCircle({ checked, className }: { checked: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full border-2 transition-[background-color,border-color,transform] duration-[var(--duration-base)] ease-out-soft",
        checked ? "scale-100 border-brand bg-brand text-white" : "border-line-strong bg-surface",
        className,
      )}
    >
      {checked && <Check size={16} strokeWidth={3.2} />}
    </span>
  );
}
