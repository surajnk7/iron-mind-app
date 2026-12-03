"use client";

import { HABIT_ICONS, type HabitIcon } from "@/storage/schema";
import { cn } from "@/lib/utils";
import { HABIT_ICON_COMPONENTS, HABIT_ICON_LABELS } from "./habit-icons";

/** The icon choices for a habit: a radio group of round buttons. */
export function IconPicker({ value, onChange, label = "Icon" }: { value: HabitIcon; onChange: (icon: HabitIcon) => void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {HABIT_ICONS.map((name) => {
        const Icon = HABIT_ICON_COMPONENTS[name];
        const on = value === name;
        return (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={HABIT_ICON_LABELS[name]}
            onClick={() => onChange(name)}
            className={cn("grid size-11 place-items-center rounded-full border", on ? "border-brand bg-surface text-brand ring-2 ring-brand/25" : "border-line bg-surface text-muted")}
          >
            <Icon size={20} />
          </button>
        );
      })}
    </div>
  );
}
