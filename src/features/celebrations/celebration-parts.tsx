"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import { m } from "framer-motion";
import { cn } from "@/lib/utils";
import { arcPath, GAUGE } from "@/components/shared/gauge-math";
import type { MilestoneView } from "./view-model";


/** Two or three stat tiles in one card, as on the reference milestone screens. */
export function StatsRow({ stats }: { stats: MilestoneView["stats"] }) {
  return (
    <ul className="grid w-full divide-x divide-line rounded-lg border border-line bg-surface p-3 shadow-card" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }} aria-label="Summary">
      {stats.map((s) => (
        <li key={s.id} className="flex min-w-0 flex-col items-center gap-0.5 px-1.5 text-center">
          <span className="text-micro text-muted">{s.label}</span>
          <span className="tnum text-h3 font-extrabold text-navy">{s.value}</span>
        </li>
      ))}
    </ul>
  );
}

/** Day 1 … Day N dots. All reached; the last one carries the milestone. */
export function Checkpoints({ items }: { items: MilestoneView["checkpoints"] }) {
  return (
    <ol className="flex w-full items-start justify-between" aria-label="Checkpoints reached">
      {items.map((c, i) => (
        <li key={c.day} className="relative flex flex-1 flex-col items-center gap-1">
          {i > 0 && <span aria-hidden className="absolute right-1/2 top-3 h-px w-full bg-line-strong" />}
          <span className={cn("relative z-10 grid size-6 place-items-center rounded-full", c.current ? "bg-brand text-white shadow-cta" : "bg-brand-soft text-brand")}>
            <Check aria-hidden size={14} strokeWidth={3} />
          </span>
          <span className={cn("text-micro", c.current ? "font-bold text-brand" : "text-muted")}>{c.label}</span>
        </li>
      ))}
    </ol>
  );
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  return (
    <div className="w-full rounded-lg border border-line bg-surface p-3 shadow-card">
      <p className="tnum mb-2 text-right text-caption font-bold text-brand">
        {value} / {max} Days
      </p>
      <div role="progressbar" aria-label="Challenge progress" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-2 overflow-hidden rounded-full bg-brand-soft">
        <m.div className="h-full rounded-full bg-brand" initial={{ width: 0 }} animate={{ width: `${(value / max) * 100}%` }} transition={{ duration: 0.9, delay: 0.5, ease: "easeOut" }} />
      </div>
    </div>
  );
}

const SPARKS = [
  { a: -70, c: "#1b62ee" },
  { a: -35, c: "#f88018" },
  { a: 0, c: "#1b62ee" },
  { a: 35, c: "#f88018" },
  { a: 70, c: "#1b62ee" },
  { a: 145, c: "#f88018" },
  { a: -145, c: "#1b62ee" },
  { a: 180, c: "#f88018" },
] as const;

/** The hero art: flame with a ring of sparks, the 50/100 gauge, or the trophy. */
export function Hero({ kind, animated, progress }: { kind: MilestoneView["hero"]; animated: boolean; progress: MilestoneView["progress"] }) {
  if (kind === "trophy") {
    return (
      <div className="relative grid place-items-center">
        <div aria-hidden className="absolute size-48 rounded-full bg-gradient-to-b from-gold-soft/70 to-transparent blur-2xl" />
        <m.div initial={animated ? { scale: 0.4, opacity: 0, y: 20 } : false} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 160, damping: 11 }}>
          <Image src="/art/brand/trophy.svg" alt="" width={128} height={140} unoptimized priority />
        </m.div>
      </div>
    );
  }
  if (kind === "gauge" && progress) {
    const f = Math.min(1, progress.value / progress.max);
    const { w, h } = GAUGE.size;
    return (
      <div className="relative mx-auto w-[220px]" style={{ aspectRatio: `${w} / ${h}` }}>
        <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 size-full" aria-hidden>
          <defs>
            <linearGradient id="celebrate-gauge" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#1b62ee" />
              <stop offset="1" stopColor="#f88018" />
            </linearGradient>
          </defs>
          <path d={arcPath(1)} fill="none" stroke="var(--color-brand-soft)" strokeWidth={GAUGE.stroke} strokeLinecap="round" />
          <m.path d={arcPath(f)} fill="none" stroke="url(#celebrate-gauge)" strokeWidth={GAUGE.stroke} strokeLinecap="round" initial={animated ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: "easeOut" }} />
        </svg>
        <m.div className="absolute inset-x-0 top-[28%] grid place-items-center" initial={animated ? { scale: 0.5, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 200, damping: 12, delay: 0.2 }}>
          <Image src="/art/icons/fire-96.webp" alt="" width={72} height={72} priority />
        </m.div>
        <p className="tnum absolute inset-x-0 bottom-0 text-center text-caption font-semibold text-muted">
          {progress.value} / {progress.max}
        </p>
      </div>
    );
  }
  return (
    <div className="relative grid size-52 place-items-center">
      {animated && kind === "sparks" &&
        SPARKS.map((s, i) => (
          <m.span
            key={i}
            aria-hidden
            className="absolute left-1/2 top-1/2 h-3 w-1 rounded-full"
            style={{ backgroundColor: s.c, rotate: s.a }}
            initial={{ x: 0, y: 0, opacity: 0 }}
            animate={{ x: Math.sin((s.a * Math.PI) / 180) * 86, y: -Math.cos((s.a * Math.PI) / 180) * 86, opacity: [0, 1, 1] }}
            transition={{ duration: 0.7, delay: 0.25 + i * 0.04, ease: "easeOut" }}
          />
        ))}
      <div aria-hidden className="absolute size-44 rounded-full bg-gradient-to-b from-gold-soft/50 to-transparent blur-xl" />
      <m.div initial={animated ? { scale: 0.3, opacity: 0 } : false} animate={{ scale: [1, 1.08, 1], opacity: 1 }} transition={animated ? { scale: { type: "keyframes", duration: 0.9, delay: 0.3 }, opacity: { duration: 0.2 } } : { duration: 0 }}>
        <Image src="/art/icons/fire-192.webp" alt="" width={140} height={140} priority />
      </m.div>
    </div>
  );
}

