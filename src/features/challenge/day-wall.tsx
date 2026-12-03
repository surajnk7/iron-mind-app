"use client";

import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { WALL_BLOCK, wallBlocks, type ActiveChallengeView } from "./view-model";

/**
 * The wall of day circles (reference: "100 Day Wall"). Longer challenges page through blocks of 100
 * so the screen never carries more than 100 circles. The grid is one labelled image for screen
 * readers; the numbers are visual.
 */
export function DayWall({ active }: { active: ActiveChallengeView }) {
  const blocks = wallBlocks(active.tier);
  const [picked, setPicked] = useState<number | null>(null);
  const block = Math.min(picked ?? active.currentBlock, blocks - 1);
  const cells = active.cells.slice(block * WALL_BLOCK, (block + 1) * WALL_BLOCK);
  const first = block * WALL_BLOCK + 1;
  const last = Math.min((block + 1) * WALL_BLOCK, active.tier);

  return (
    <Card pad="md" aria-labelledby="wall-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="wall-title" className="flex items-center gap-2 text-h3 font-bold text-navy">
          <CalendarDays aria-hidden size={20} className="text-brand" />
          {active.tier} Day Wall
        </h2>
        <span className="tnum text-caption text-muted">
          {active.progress} / {active.tier} completed
        </span>
      </div>

      {blocks > 1 && (
        <div className="mt-3 flex items-center justify-between rounded-full bg-tint px-1 py-1">
          <button type="button" aria-label="Previous 100 days" disabled={block === 0} onClick={() => setPicked(block - 1)} className="grid size-9 place-items-center rounded-full text-brand disabled:text-faint">
            <ChevronLeft aria-hidden size={18} />
          </button>
          <span aria-live="polite" className="tnum text-caption font-bold text-navy">
            Days {first}–{last}
          </span>
          <button type="button" aria-label="Next 100 days" disabled={block >= blocks - 1} onClick={() => setPicked(block + 1)} className="grid size-9 place-items-center rounded-full text-brand disabled:text-faint">
            <ChevronRight aria-hidden size={18} />
          </button>
        </div>
      )}

      <div
        role="img"
        aria-label={`${active.progress} of ${active.tier} days completed. ${active.todaySlot === active.progress ? "Today counts." : `Day ${active.todaySlot} is today.`}`}
        className="mt-4 grid grid-cols-10 gap-x-1.5 gap-y-2"
        data-testid="day-wall"
      >
        {cells.map((c) => (
          <span
            key={c.n}
            data-state={c.state}
            data-today={c.today ? "true" : undefined}
            className={cn(
              "tnum grid aspect-square place-items-center rounded-full text-[10px] font-bold leading-none",
              c.n >= 1000 && "text-[8px]",
              c.state === "done" ? "bg-brand text-white" : "bg-tint text-muted",
              c.today && (c.state === "done" ? "ring-2 ring-gold ring-offset-2 ring-offset-surface" : "ring-2 ring-brand ring-offset-2 ring-offset-surface"),
            )}
          >
            {c.n}
          </span>
        ))}
      </div>
    </Card>
  );
}

