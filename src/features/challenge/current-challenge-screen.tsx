"use client";

import { useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, RotateCw, Target, Trophy } from "lucide-react";
import { arcPath, GAUGE, gaugeFraction } from "@/components/shared/gauge-math";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useApp, useEvaluation } from "@/state/app-store";
import { MountainArt } from "./art";
import { ChallengeSkeleton } from "./challenge-screen";
import { DayWall } from "./day-wall";
import { buildChallengeView, type ActiveChallengeView } from "./view-model";

function HeroGauge({ active }: { active: ActiveChallengeView }) {
  const { w, h } = GAUGE.size;
  const fill = arcPath(gaugeFraction(active.progress, active.tier));
  return (
    <div role="progressbar" aria-label="Challenge progress" aria-valuemin={0} aria-valuemax={active.tier} aria-valuenow={active.progress} aria-valuetext={`${active.progress} of ${active.tier} days`} className="relative w-[44%] max-w-[170px] shrink-0" style={{ aspectRatio: `${w} / ${h}` }}>
      <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 size-full" aria-hidden>
        <path d={arcPath(1)} fill="none" stroke="var(--color-brand-soft)" strokeWidth={GAUGE.stroke} strokeLinecap="round" />
        {fill && <path d={fill} fill="none" stroke="var(--color-brand)" strokeWidth={GAUGE.stroke} strokeLinecap="round" />}
      </svg>
      <div className="absolute inset-x-0 top-[34%] text-center">
        <p className="tnum text-h2 font-extrabold leading-tight text-navy">
          {active.progress} / {active.tier}
        </p>
        <p className="text-caption text-muted">Days</p>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Target; label: string; value: number }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 px-1 text-center">
      <span aria-hidden className="grid size-8 place-items-center rounded-full bg-brand-soft text-brand">
        <Icon size={16} strokeWidth={2.4} />
      </span>
      <span className="text-micro leading-tight text-muted">{label}</span>
      <span className="tnum text-h3 font-extrabold text-navy">{value}</span>
    </div>
  );
}

function Stats({ active }: { active: ActiveChallengeView }) {
  return (
    <div className="grid grid-cols-[1.35fr_1fr_1fr_1fr] items-start divide-x divide-line rounded-lg border border-line bg-tint p-3" role="group" aria-label="Challenge stats">
      <div className="flex min-w-0 flex-col items-center gap-1 px-1 text-center">
        <Image src="/art/brand/flame.svg" alt="" width={20} height={26} unoptimized className="h-8 w-auto" />
        <span className="text-micro leading-tight text-muted">Current Streak</span>
        <span className="tnum text-h3 font-extrabold text-navy">{active.streak === 1 ? "1 Day" : `${active.streak} Days`}</span>
      </div>
      <Stat icon={Target} label="Perfect Days" value={active.perfectDays} />
      <Stat icon={RotateCw} label="Restores Used" value={active.restoresUsed} />
      <Stat icon={Pause} label="Pauses Used" value={active.pausesUsed} />
    </div>
  );
}

function Upcoming({ items }: { items: ActiveChallengeView["upcoming"] }) {
  if (items.length === 0) return null;
  return (
    <Card pad="md" aria-labelledby="upcoming-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="upcoming-title" className="flex items-center gap-2 text-h3 font-bold text-navy">
          <Trophy aria-hidden size={20} className="text-brand" />
          Upcoming Milestones
        </h2>
        <span className="text-caption text-muted">Keep going!</span>
      </div>
      <ol className="mt-3 flex items-start justify-between gap-1 rounded-lg bg-tint p-3">
        {items.map((m, i) => (
          <li key={m.day} className="contents">
            {i > 0 && <ChevronRight aria-hidden size={16} className="mt-4 shrink-0 text-faint" />}
            <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
              <span aria-hidden className="tnum grid size-11 place-items-center rounded-full bg-brand-soft text-h3 font-extrabold text-brand">
                {m.day}
              </span>
              <span className="text-caption font-bold text-navy">Day {m.day}</span>
              <span className="text-micro leading-tight text-muted">{m.title}</span>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function CurrentChallengeScreen() {
  const router = useRouter();
  const status = useApp((s) => s.status);
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const ev = useEvaluation();
  const view = useMemo(() => (ev && data.user ? buildChallengeView(data, ev, today) : null), [ev, data, today]);
  const active = view?.active ?? null;

  // Nothing active (not started, or between tiers): the list is where to start one.
  useEffect(() => {
    if (status === "ready" && view && !view.active) router.replace("/challenge");
  }, [status, view, router]);

  if (status === "loading" || (status === "ready" && !view) || (view && !active)) return <ChallengeSkeleton />;
  if (!active) return null;

  return (
    <div className="space-y-4">
      <header className="relative flex items-center justify-center py-1">
        <Link href="/challenge" aria-label="Back to challenges" className="absolute left-0 grid size-11 place-items-center rounded-full bg-surface text-navy shadow-card">
          <ChevronLeft aria-hidden size={22} />
        </Link>
        <h1 className="text-h2 font-extrabold text-navy">Current Challenge</h1>
      </header>

      <Card pad="md" className="space-y-4">
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span aria-hidden className="mb-3 grid size-11 place-items-center rounded-md bg-brand-soft">
              <MountainArt className="size-8" />
            </span>
            <h2 className="text-h1 font-extrabold text-navy">{active.name}</h2>
            <p className="mt-1 text-caption text-muted">{active.heroTagline}</p>
          </div>
          <HeroGauge active={active} />
        </div>
        <Stats active={active} />
      </Card>

      <DayWall active={active} />
      <Upcoming items={active.upcoming} />

      <Button asChild>
        <Link href="/">
          Continue Journey
          <ArrowRight aria-hidden size={18} />
        </Link>
      </Button>
    </div>
  );
}
