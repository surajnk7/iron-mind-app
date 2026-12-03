"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CalendarDays, ChevronRight, Flame, Lock, Check, Star, Trophy } from "lucide-react";
import { ProgressRing } from "@/components/shared/progress-ring";
import { StatCard } from "@/components/shared/stat-card";
import { ScreenHeader } from "@/components/shell/screen-header";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/dialog";
import { formatDay } from "@/features/settings/format";
import { cn } from "@/lib/utils";
import { ContributionGrid, HeatLegend, MonthNav } from "./calendar-parts";
import { completedLabel, DayDetailBody } from "./day-detail";
import { buildJourneyView, clampMonth, dayDetail, monthGrid, monthOf, monthRange, weekdayName, type JourneyView } from "./model";
import { useJourneyData } from "./use-journey";

export function JourneySkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="animate-pulse space-y-4">
      <div className="h-8 w-40 rounded bg-tint" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.6rem),1fr))] gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[72px] rounded-lg bg-tint" />
        ))}
      </div>
      <div className="h-72 rounded-lg bg-tint" />
      <div className="h-40 rounded-lg bg-tint" />
    </div>
  );
}

function MilestoneTimeline({ items }: { items: JourneyView["milestones"] }) {
  return (
    <Card pad="md" aria-labelledby="timeline-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="timeline-title" className="flex items-center gap-2 text-h3 font-bold text-navy">
          <Trophy aria-hidden size={20} className="text-brand" />
          Milestone Timeline
        </h2>
        <span className="text-caption text-muted">Keep going!</span>
      </div>
      <div tabIndex={0} role="region" aria-label="Milestones, scroll sideways for more" className="-mx-1 mt-4 overflow-x-auto px-1 pb-1">
        <ol className="flex w-max items-start">
          {items.map((m, i) => {
            const earned = m.earnedOn !== null;
            const prevEarned = i > 0 && items[i - 1].earnedOn !== null;
            return (
              <li key={m.day} className="relative flex w-[4.75rem] flex-col items-center gap-1 text-center" data-earned={earned}>
                {i > 0 && <span aria-hidden className={cn("absolute right-1/2 top-5 h-0.5 w-full", earned && prevEarned ? "bg-brand" : prevEarned ? "bg-brand/40" : "border-t-2 border-dashed border-line-strong")} />}
                <span className={cn("relative z-10 grid size-11 place-items-center rounded-full", earned ? "bg-brand text-white shadow-cta" : "bg-tint text-faint ring-1 ring-line")}>
                  {earned ? <Check aria-hidden size={20} strokeWidth={3} /> : <Lock aria-hidden size={16} />}
                </span>
                <span className="text-caption font-bold text-navy">Day {m.day}</span>
                <span className="px-0.5 text-micro leading-tight text-muted">{m.title}</span>
                <span className="sr-only">{earned ? `Earned on ${formatDay(m.earnedOn)}` : "Locked"}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </Card>
  );
}

function ChallengeCard({ challenge }: { challenge: JourneyView["challenge"] }) {
  const active = challenge.kind === "active";
  return (
    <Link href={active ? "/challenge/current" : "/challenge"} className="block rounded-lg">
      <Card pad="md" className="flex items-center gap-3.5">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
          <Trophy size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-caption text-muted">Current Challenge</p>
          <p className="text-h3 font-extrabold text-navy">{active ? challenge.name : challenge.label}</p>
          {active && (
            <p className="tnum text-caption text-muted">
              {challenge.progress} / {challenge.tier} Days Completed
            </p>
          )}
        </div>
        {active && <ProgressRing percent={challenge.percent} size={64} label="Challenge progress" />}
        <ChevronRight aria-hidden size={18} className="shrink-0 text-faint" />
      </Card>
    </Link>
  );
}

export function JourneyScreen() {
  const { status, data, ev, today } = useJourneyData();
  const [month, setMonth] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const view = useMemo(() => (ev ? buildJourneyView(ev) : null), [ev]);
  const range = useMemo(() => (ev ? monthRange(ev, today) : null), [ev, today]);

  if (status === "loading" || (status === "ready" && (!view || !ev || !range))) return <JourneySkeleton />;
  if (!view || !ev || !range) return null; // corrupt / unavailable: the banner explains

  const shown = clampMonth(month ?? monthOf(today), range);
  const weeks = monthGrid(shown, ev, today);
  const detail = selected ? dayDetail(data, ev, selected, today) : null;

  return (
    <div className="space-y-4">
      <ScreenHeader title="Journey" subtitle="Your consistency story" />

      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.6rem),1fr))] gap-3" role="group" aria-label="Your numbers">
        <StatCard icon={Flame} tone="amber" label="Current Streak" value={`${view.streak} ${view.streak === 1 ? "Day" : "Days"}`} />
        <StatCard icon={Trophy} tone="violet" label="Best Streak" value={`${view.best} ${view.best === 1 ? "Day" : "Days"}`} />
        <StatCard icon={Star} tone="green" label="Perfect Days" value={String(view.perfectDays)} />
        <StatCard icon={CalendarCheck} tone="blue" label="Total Completed Days" value={String(view.completedDays)} />
      </div>

      <Card pad="md" aria-labelledby="contrib-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="contrib-title" className="flex items-center gap-2 text-h3 font-bold text-navy">
            <CalendarDays aria-hidden size={20} className="text-brand" />
            <span className="leading-tight">Contribution Calendar</span>
          </h2>
        </div>
        <MonthNav month={shown} min={range.min} max={range.max} onChange={setMonth} short />
        <ContributionGrid weeks={weeks} selected={selected} onSelect={setSelected} />
        <HeatLegend />
        <Link href="/journey/calendar" className="mt-3 inline-flex min-h-11 items-center gap-1 text-caption font-bold text-brand">
          Open full calendar <ChevronRight aria-hidden size={14} />
        </Link>
      </Card>

      <MilestoneTimeline items={view.milestones} />
      <ChallengeCard challenge={view.challenge} />

      <Sheet open={detail !== null} onClose={() => setSelected(null)} title={detail ? `${weekdayName(detail.date)}, ${detail.title}` : "Day"} description={detail ? (completedLabel(detail) ?? undefined) : undefined}>
        {detail && <DayDetailBody detail={detail} />}
      </Sheet>
    </div>
  );
}
