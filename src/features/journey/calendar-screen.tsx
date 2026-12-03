"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, ChevronLeft, ChevronRight, Flame, Star, Trophy } from "lucide-react";
import { StatCard } from "@/components/shared/stat-card";
import { Card } from "@/components/ui/card";
import { MountainArt } from "@/features/challenge/art";
import { HeatLegend, MonthCircles, MonthNav } from "./calendar-parts";
import { completedLabel, DayDetailBody } from "./day-detail";
import { JourneySkeleton } from "./journey-screen";
import { buildJourneyView, clampMonth, dayDetail, monthGrid, monthOf, monthRange } from "./model";
import { useJourneyData } from "./use-journey";

export function CalendarScreen() {
  const { status, data, ev, today } = useJourneyData();
  const [month, setMonth] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const view = useMemo(() => (ev ? buildJourneyView(ev) : null), [ev]);
  const range = useMemo(() => (ev ? monthRange(ev, today) : null), [ev, today]);

  if (status === "loading" || (status === "ready" && (!view || !ev || !range))) return <JourneySkeleton />;
  if (!view || !ev || !range) return null;

  const shown = clampMonth(month ?? monthOf(today), range);
  const weeks = monthGrid(shown, ev, today);
  const pick = selected ?? today;
  const detail = dayDetail(data, ev, pick, today);
  const pill = completedLabel(detail);
  const ch = view.challenge;

  return (
    <div className="space-y-4">
      <header className="flex items-start gap-3">
        <Link href="/journey" aria-label="Back to Journey" className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-navy shadow-card">
          <ChevronLeft aria-hidden size={22} />
        </Link>
        <div className="min-w-0">
          <h1 className="text-h1 font-extrabold text-navy">Calendar</h1>
          <p className="text-body text-muted">Track your consistency</p>
        </div>
      </header>

      <Card pad="md">
        <MonthNav month={shown} min={range.min} max={range.max} onChange={setMonth} />
        <MonthCircles weeks={weeks} selected={pick} onSelect={setSelected} />
        <HeatLegend />
      </Card>

      <Card pad="md" aria-labelledby="day-title" data-testid="day-detail">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="min-w-0">
            <h2 id="day-title" className="text-h2 font-bold text-navy">
              {detail.title}
            </h2>
            <p className="text-body text-muted">{detail.weekday}</p>
          </div>
          {pill && <span className="tnum shrink-0 rounded-full bg-brand-soft px-3 py-1 text-caption font-bold text-brand">{pill}</span>}
        </div>
        <div className="mt-3">
          <DayDetailBody detail={detail} />
        </div>
      </Card>

      <section aria-labelledby="progress-title" className="space-y-3">
        <h2 id="progress-title" className="text-h3 font-bold text-navy">
          Your Progress
        </h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.6rem),1fr))] gap-3">
          <StatCard icon={Flame} tone="amber" label="Current Streak" value={`${view.streak} ${view.streak === 1 ? "Day" : "Days"}`} />
          <StatCard icon={Trophy} tone="violet" label="Best Streak" value={`${view.best} ${view.best === 1 ? "Day" : "Days"}`} />
          <StatCard icon={CalendarCheck} tone="blue" label="Total Completed Days" value={String(view.completedDays)} />
          <StatCard icon={Star} tone="amber" label="Perfect Days" value={String(view.perfectDays)} />
        </div>
      </section>

      <Link href={ch.kind === "active" ? "/challenge/current" : "/challenge"} className="block rounded-lg">
        <Card tone="wash" pad="md" className="relative flex items-center overflow-hidden">
          <MountainArt className="absolute -right-2 bottom-0 h-20 w-32 opacity-80" />
          <div className="relative min-w-0 flex-1">
            <p className="text-micro font-bold uppercase tracking-wide text-brand">Current Challenge</p>
            <p className="text-h3 font-extrabold text-navy">{ch.kind === "active" ? ch.name : ch.label}</p>
            {ch.kind === "active" && (
              <>
                <p className="tnum text-caption text-muted">
                  {ch.progress} / {ch.tier} Days
                </p>
                <div aria-hidden className="mt-2 h-1.5 w-2/3 overflow-hidden rounded-full bg-brand-soft">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${ch.percent}%` }} />
                </div>
              </>
            )}
          </div>
          <ChevronRight aria-hidden size={18} className="relative shrink-0 text-faint" />
        </Card>
      </Link>
    </div>
  );
}
