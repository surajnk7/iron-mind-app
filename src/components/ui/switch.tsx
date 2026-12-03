import { cn } from "@/lib/utils";

/** An on/off switch. The label comes from `aria-labelledby` / `aria-label`; the 44px hit area is the whole row. */
export function Switch({ checked, onChange, disabled, ...aria }: { checked: boolean; onChange: (next: boolean) => void; disabled?: boolean; "aria-label"?: string; "aria-labelledby"?: string; "aria-describedby"?: string; id?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="grid h-11 w-14 shrink-0 place-items-center rounded-full disabled:opacity-45"
      {...aria}
    >
      <span aria-hidden className={cn("relative h-8 w-[52px] rounded-full transition-colors", checked ? "bg-brand" : "bg-line-strong")}>
        <span className={cn("absolute top-1 size-6 rounded-full bg-white shadow-card transition-[left]", checked ? "left-[24px]" : "left-1")} />
      </span>
    </button>
  );
}
