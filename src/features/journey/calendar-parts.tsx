"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { addMonths, monthLabel, monthShort, type CalendarCell, type MonthKey } from "./model";

export function MonthNav({ month, min, max, onChange, short = false }: { month: MonthKey; min: MonthKey; max: MonthKey; onChange: (m: MonthKey) => void; short?: boolean }) {
  const btn = "grid size-10 place-items-center rounded-full text-brand disabled:text-faint";
  return (
    <div className="flex items-center justify-between gap-2">
      <button type="button" className={btn} aria-label="Previous month" disabled={month <= min} onClick={() => onChange(addMonths(month, -1))}>
        <ChevronLeft aria-hidden size={20} />
      </button>
      <h2 aria-live="polite" className={cn("font-bold text-navy", short ? "text-body" : "text-h3")}>
        {short ? monthShort(month) : monthLabel(month)}
      </h2>
      <button type="button" className={btn} aria-label="Next month" disabled={month >= max} onClick={() => onChange(addMonths(month, 1))}>
        <ChevronRight aria-hidden size={20} />
      </button>
    </div>
  );
}

const HEAT = ["border border-line bg-heat-0 text-navy", "bg-heat-1 text-navy", "bg-heat-2 text-navy", "bg-heat-3 text-navy", "bg-heat-4 text-white"] as const;
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Markers for the two statuses that are not about habit counts. Never colour alone. */
function statusClass(c: CalendarCell) {
  if (c.status === "paused") return "border-2 border-dashed border-brand/60 bg-surface text-navy";
  return HEAT[c.level];
}

/** Calendar screen: month of round day cells. Select a day to see its details. */
export function MonthCircles({ weeks, selected, onSelect }: { weeks: (CalendarCell | null)[][]; selected: string; onSelect: (date: string) => void }) {
  return (
    <div role="grid" aria-label="Calendar" className="mt-2">
      <div role="row" className="grid grid-cols-7 pb-2 text-center text-caption text-muted">
        {DAY_NAMES.map((n) => (
          <span key={n} role="columnheader">
            {n}
          </span>
        ))}
      </div>
      {weeks.map((week, wi) => (
        <div key={wi} role="row" className="grid grid-cols-7 gap-y-2 py-0.5">
          {week.map((c, i) =>
            c === null ? (
              <span key={i} role="gridcell" />
            ) : (
              <span key={c.date} role="gridcell" className="grid place-items-center">
                <button
                  type="button"
                  aria-label={c.label}
                  aria-pressed={selected === c.date}
                  aria-current={c.isToday ? "date" : undefined}
                  disabled={!c.selectable}
                  data-level={c.level}
                  data-status={c.status}
                  onClick={() => onSelect(c.date)}
                  className={cn(
                    "tnum relative grid aspect-square w-full max-w-10 place-items-center rounded-full text-caption font-bold transition-shadow",
                    c.selectable ? statusClass(c) : "text-faint",
                    c.isToday && "ring-2 ring-brand ring-offset-2 ring-offset-surface",
                    selected === c.date && "outline outline-2 outline-offset-2 outline-navy",
                  )}
                >
                  {c.day}
                  {c.status === "restored" && <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-gold ring-2 ring-surface" />}
                </button>
              </span>
            ),
          )}
        </div>
      ))}
    </div>
  );
}

/** Journey: the GitHub-style grid, one row per week as in the reference. Select a square for its details. */
export function ContributionGrid({ weeks, selected, onSelect }: { weeks: (CalendarCell | null)[][]; selected: string | null; onSelect: (date: string) => void }) {
  return (
    <div role="grid" aria-label="Contribution calendar" className="mt-3">
      <div role="row" className="grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] gap-x-1.5 pb-2 text-center text-micro text-muted">
        <span />
        {DAY_NAMES.map((n) => (
          <span key={n} role="columnheader">
            {n}
          </span>
        ))}
      </div>
      {weeks.map((week, wi) => (
        <div key={wi} role="row" className="grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] items-center gap-x-1.5 gap-y-1.5 py-[3px]">
          <span className="text-micro text-muted">Week {wi + 1}</span>
          {week.map((c, i) =>
            c === null ? (
              <span key={i} role="gridcell" />
            ) : (
              <span key={c.date} role="gridcell" className="grid place-items-center">
                <button
                  type="button"
                  aria-label={c.label}
                  aria-pressed={selected === c.date}
                  aria-current={c.isToday ? "date" : undefined}
                  disabled={!c.selectable}
                  data-level={c.level}
                  data-status={c.status}
                  onClick={() => onSelect(c.date)}
                  className={cn(
                    "relative aspect-square w-full rounded-[6px]",
                    c.selectable ? statusClass(c) : "bg-tint/60",
                    c.isToday && "ring-2 ring-brand ring-offset-1 ring-offset-surface",
                  )}
                >
                  {c.status === "restored" && <span aria-hidden className="absolute inset-0 m-auto size-1.5 rounded-full bg-gold" />}
                </button>
              </span>
            ),
          )}
        </div>
      ))}
    </div>
  );
}

/** Less → More, plus the two markers. */
export function HeatLegend() {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-micro text-muted" aria-label="Legend">
      <span className="flex items-center gap-1">
        Less
        {HEAT.map((h, i) => (
          <span key={i} aria-hidden className={cn("size-3.5 rounded-[4px]", h)} />
        ))}
        More
      </span>
      <span className="flex items-center gap-3">
        <span className="flex items-center gap-1">
          <span aria-hidden className="size-3.5 rounded-[4px] border-2 border-dashed border-brand/60" />
          Paused
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden className="grid size-3.5 place-items-center rounded-[4px] border border-line bg-heat-0">
            <span className="size-1.5 rounded-full bg-gold" />
          </span>
          Restored
        </span>
      </span>
    </div>
  );
}
