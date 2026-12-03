"use client";

import { REASONS, type Reason } from "@/domain/types";
import { cn } from "@/lib/utils";

/** The five reasons both Restore and Pause ask for (reference): a radio group of pills. */
export function ReasonPicker({ value, onChange, name }: { value: Reason | null; onChange: (r: Reason) => void; name: string }) {
  return (
    <fieldset>
      <legend className="mb-3 text-h3 font-bold text-navy">Reason</legend>
      <div role="radiogroup" aria-label="Reason" className="flex flex-wrap gap-2.5">
        {REASONS.map((r) => {
          const on = value === r;
          return (
            <label
              key={r}
              className={cn(
                "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-body font-medium transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand",
                on ? "border-brand bg-brand-wash text-navy" : "border-line bg-surface text-muted hover:border-line-strong",
              )}
            >
              <input type="radio" name={name} value={r} checked={on} onChange={() => onChange(r)} className="sr-only" />
              <span aria-hidden className={cn("grid size-5 place-items-center rounded-full border-2", on ? "border-brand bg-brand" : "border-line-strong")}>
                {on && <span className="size-2 rounded-full bg-white" />}
              </span>
              {r}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
