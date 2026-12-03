import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import { ArrowRight, CodeXml, Dumbbell, Flame, Lock, MapPin, Newspaper, Share, ShieldCheck, Target, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CheckCircle } from "@/components/ui/check-circle";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pill } from "@/components/ui/pill";
import { SectionTitle } from "@/components/ui/section-title";
import { HeatCell, type HeatLevel } from "@/components/shared/heat-cell";
import { StatCard } from "@/components/shared/stat-card";
import { BottomNavView } from "@/components/shell/bottom-nav";
import { contrast, grade } from "@/lib/contrast";
import { SCENES, sceneImage, type SceneId } from "@/lib/scene";
import { DemoChips, DemoDates, DemoHabits } from "./demos";

export const metadata: Metadata = { title: "Style guide", robots: { index: false } };

type Source = "measured" | "AA-adjusted" | "derived";
interface Swatch {
  token: string;
  hex: string;
  source: Source;
  fg: string; // text colour shown on / against this swatch
  bg?: string; // when the swatch itself is the text colour, the surface it sits on
  note: string;
}

const WHITE = "#ffffff";
const GROUPS: { title: string; items: Swatch[] }[] = [
  {
    title: "Brand",
    items: [
      { token: "brand", hex: "#1b62ee", source: "measured", fg: WHITE, note: "CTA, check, active pill" },
      { token: "brand-strong", hex: "#154fc4", source: "derived", fg: WHITE, note: "pressed" },
      { token: "brand-soft", hex: "#e8f0ff", source: "derived", fg: "#1b62ee", note: "icon circles, active tab (reference circles measured #DCECFF)" },
      { token: "brand-wash", hex: "#f1f6ff", source: "derived", fg: "#0f2557", note: "quote / banner" },
    ],
  },
  {
    title: "Text",
    items: [
      { token: "navy", hex: "#0f2557", source: "measured", fg: "#0f2557", bg: "#f7fbfe", note: "headings, body" },
      { token: "muted", hex: "#5b6b92", source: "AA-adjusted", fg: "#5b6b92", bg: WHITE, note: "measured #697BA1 = 4.2:1" },
      { token: "faint", hex: "#98a5bd", source: "measured", fg: "#98a5bd", bg: WHITE, note: "decorative only, never required text" },
    ],
  },
  {
    title: "Surfaces",
    items: [
      { token: "canvas", hex: "#f7fbfe", source: "measured", fg: "#0f2557", note: "page background" },
      { token: "surface", hex: "#ffffff", source: "measured", fg: "#0f2557", note: "cards" },
      { token: "tint", hex: "#eef5fe", source: "measured", fg: "#0f2557", note: "completed habit, stat tiles" },
      { token: "line", hex: "#e3ebf6", source: "measured", fg: "#0f2557", note: "hairlines" },
      { token: "line-strong", hex: "#c9d6ec", source: "derived", fg: "#0f2557", note: "unchecked toggle ring" },
    ],
  },
  {
    title: "Achievement accents (orange = streak + achievements only)",
    items: [
      { token: "streak", hex: "#f88018", source: "measured", fg: "#0f2557", note: "flame orange" },
      { token: "gold", hex: "#e9a21f", source: "derived", fg: "#0f2557", note: "badge frames, ribbons" },
      { token: "tint-green", hex: "#cff4e1", source: "measured", fg: "#1c8a58", note: "Restores used, stats only" },
      { token: "tint-amber", hex: "#feeeca", source: "measured", fg: "#b86e00", note: "Perfect days, stats only" },
      { token: "tint-violet", hex: "#e6e1ff", source: "derived", fg: "#5b43d6", note: "Best streak, stats only" },
      { token: "danger", hex: "#c8323f", source: "derived", fg: WHITE, note: "reset data (not in reference)" },
    ],
  },
];

const TYPE: { cls: string; name: string; spec: string; sample: string }[] = [
  { cls: "text-display font-extrabold", name: "display", spec: "56 / 56 · 800", sample: "DAY 100" },
  { cls: "text-numeral font-extrabold tnum", name: "numeral", spec: "64 / 64 · 800", sample: "24" },
  { cls: "text-h1 font-extrabold", name: "h1", spec: "28 / 34 · 800", sample: "Good Morning, Saanvi" },
  { cls: "text-h2 font-bold", name: "h2", spec: "20 / 26 · 700", sample: "Today's Habits" },
  { cls: "text-h3 font-bold", name: "h3", spec: "16 / 22 · 700", sample: "Cybersecurity" },
  { cls: "text-body font-medium", name: "body", spec: "15 / 22 · 500", sample: "You showed up. That's what matters." },
  { cls: "text-caption font-medium text-muted", name: "caption", spec: "13 / 18 · 500", sample: "Learn • Build • Stay Curious" },
  { cls: "text-micro font-semibold text-muted", name: "micro", spec: "11 / 14 · 600", sample: "Home  Challenge  News  Journey" },
];

const HEAT: { level: HeatLevel; n: number }[] = [
  { level: 0, n: 6 },
  { level: 1, n: 12 },
  { level: 2, n: 3 },
  { level: 3, n: 23 },
  { level: 4, n: 9 },
];

const SCENE_IDS: SceneId[] = ["morning", "afternoon", "evening", "night"];
const BADGES = [7, 30, 50, 100, 200, 365, 1000] as const;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div>
        <h2 className="text-h2 font-extrabold text-navy">{title}</h2>
        {hint && <p className="mt-0.5 text-caption text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function SwatchCard({ s }: { s: Swatch }) {
  const [fg, bg] = s.bg ? [s.fg, s.bg] : [s.fg, s.hex];
  const ratio = contrast(fg, bg);
  const g = grade(ratio);
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="grid h-16 place-items-center text-body font-bold" style={{ background: s.hex, color: s.bg ? s.hex : s.fg }}>
        {s.bg ? <span className="rounded-md px-2" style={{ background: s.bg }}>Aa</span> : "Aa"}
      </div>
      <div className="p-3">
        <p className="text-caption font-bold text-navy">{s.token}</p>
        <p className="tnum text-micro text-muted">
          {s.hex} · {s.source}
        </p>
        <p className="mt-1 text-micro text-muted">{s.note}</p>
        <p className={g === "fail" ? "mt-1 text-micro font-bold text-danger" : "mt-1 text-micro font-bold text-navy"}>
          {ratio.toFixed(1)}:1 {g}
        </p>
      </div>
    </div>
  );
}

export default function StyleGuidePage() {
  // A development reference for the design tokens, not part of the shipped app.
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-12 bg-canvas px-5 py-10 sm:my-6 sm:rounded-xl sm:border sm:border-line">
      <header>
        <Pill>Phase 1</Pill>
        <h1 className="mt-3 text-h1 font-extrabold text-navy">Iron Mind design system</h1>
        <p className="mt-1 max-w-prose text-body text-muted">
          Tokens measured from the reference PDF, primitives built to them. Colours are exact medians; sizes follow
          iOS minimums because the mockups are not at a consistent scale.
        </p>
      </header>

      <Section title="Colour" hint="Measured from ui_reference.pdf (medians over masked regions). Ratios are computed from the token values.">
        <div className="flex flex-col gap-6">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <h3 className="mb-2 text-h3 font-bold text-navy">{g.title}</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {g.items.map((s) => (
                  <SwatchCard key={s.token} s={s} />
                ))}
              </div>
            </div>
          ))}
          <div>
            <h3 className="mb-2 text-h3 font-bold text-navy">Contribution ramp (Calendar)</h3>
            <Card className="flex flex-wrap items-center gap-4">
              {HEAT.map(({ level, n }) => (
                <div key={level} className="flex flex-col items-center gap-1.5">
                  <HeatCell level={level} label={`level ${level}`}>
                    {n}
                  </HeatCell>
                  <span className="text-micro text-muted">level {level}</span>
                </div>
              ))}
              <div className="flex flex-col items-center gap-1.5">
                <HeatCell level={4} today label="today">
                  18
                </HeatCell>
                <span className="text-micro text-muted">today</span>
              </div>
              <p className="max-w-xs text-caption text-muted">
                Levels 1–3 use navy numerals (≥6:1); level 4 uses white (5.7:1). Intensity is never colour-only: the day
                number is always shown.
              </p>
            </Card>
          </div>
        </div>
      </Section>

      <Section title="Typography" hint="Plus Jakarta Sans, self-hosted variable font (weights 200–800, Latin subset, 32 KB).">
        <Card className="flex flex-col divide-y divide-line" pad="none">
          {TYPE.map((t) => (
            <div key={t.name} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3">
              <p className={t.cls}>{t.sample}</p>
              <p className="tnum text-micro text-muted">
                {t.name} · {t.spec}
              </p>
            </div>
          ))}
        </Card>
      </Section>

      <div className="grid gap-12 lg:grid-cols-2">
        <Section title="Buttons" hint="Pill, 56 / 48 / 44 px. Primary carries the blue glow from the references.">
          <Card className="flex flex-col gap-3">
            <Button trailingIcon={<ArrowRight size={20} aria-hidden />}>Continue Journey</Button>
            <Button variant="secondary" leadingIcon={<Share size={18} aria-hidden />}>
              Share Achievement
            </Button>
            <Button variant="primary" size="md" leadingIcon={<Trophy size={18} aria-hidden />}>
              Unlock 200 Day Challenge
            </Button>
            <div className="flex flex-wrap gap-3">
              <Button size="sm">Activate Pause</Button>
              <Button size="sm" variant="ghost">
                Cancel
              </Button>
              <Button size="sm" disabled>
                Disabled
              </Button>
            </div>
          </Card>
        </Section>

        <Section title="Controls" hint="Click them: all interactive, keyboard-focusable.">
          <Card className="flex flex-col gap-5">
            <div>
              <p className="mb-2 text-caption font-bold text-navy">Week strip</p>
              <DemoDates />
            </div>
            <div>
              <p className="mb-2 text-caption font-bold text-navy">Reason chips (Pause / Restore)</p>
              <DemoChips />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <CheckCircle checked={false} />
                <CheckCircle checked />
                <span className="text-caption text-muted">check</span>
              </div>
              <Pill>24% Complete</Pill>
              <Pill tone="neutral">3 / 4 completed</Pill>
            </div>
          </Card>
        </Section>
      </div>

      <div className="grid gap-12 lg:grid-cols-2">
        <Section title="Habit rows" hint="Completed rows tint blue, as in the Home reference. The whole row is the checkbox.">
          <div className="flex flex-col gap-3">
            <SectionTitle meta="3 / 4 completed">Today&apos;s Habits</SectionTitle>
            <DemoHabits />
          </div>
        </Section>

        <Section title="Stat tiles + quote banner">
          <div className="grid grid-cols-2 gap-3">
            <StatCard icon={Flame} label="Current Streak" value="24 Days" />
            <StatCard icon={Trophy} tone="violet" label="Best Streak" value="62 Days" />
            <StatCard icon={Target} tone="amber" label="Perfect Days" value="18" />
            <StatCard icon={Lock} tone="green" label="Restores Used" value="1" />
          </div>
          <Card tone="wash" className="text-h3 font-semibold text-navy">
            “Discipline today builds the freedom of tomorrow.”
          </Card>
        </Section>
      </div>

      <Section title="Icons" hint="Lucide in brand blue on pale-blue circles (decision D2/D3). The flame is the approved fire.png.">
        <Card className="flex flex-wrap items-center gap-5">
          {[ShieldCheck, CodeXml, Dumbbell, Newspaper, MapPin].map((I, i) => (
            <IconCircle key={i} icon={I} size="lg" />
          ))}
          <IconCircle size="lg" tone="blue">
            <Image src="/art/icons/fire-96.webp" alt="" width={34} height={34} />
          </IconCircle>
          <div className="flex items-center gap-3">
            <IconCircle icon={MapPin} size="sm" />
            <IconCircle icon={MapPin} size="md" />
            <IconCircle icon={MapPin} size="lg" />
            <span className="text-caption text-muted">40 / 44 / 56</span>
          </div>
        </Card>
      </Section>

      <Section title="Header scenes" hint="Night uses white text on the untouched image (decision D1); the others use navy. Bottom fades to the canvas.">
        <div className="grid gap-3 sm:grid-cols-2">
          {SCENE_IDS.map((id) => {
            const sc = SCENES[id];
            const white = sc.textOn === "white";
            return (
              <div key={id} className="relative h-44 overflow-hidden rounded-lg border border-line">
                <Image src={sceneImage(id, 720)} alt="" fill sizes="(min-width: 640px) 480px, 100vw" className="object-cover" />
                <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, transparent 55%, var(--color-canvas) 100%)" }} />
                <div className={white ? "relative p-5 text-white" : "relative p-5 text-navy"}>
                  <p className="text-h3 font-semibold">{sc.greeting},</p>
                  <p className="text-h1 font-extrabold">Saanvi</p>
                </div>
                <p className="absolute bottom-2 left-5 text-micro font-bold text-navy">
                  {id} · {sc.hours[0]}:00–{sc.hours[1]}:00 · {sc.textOn} text
                </p>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Badges, trophy, flame" hint="SVG, centred and audited (scripts/audit-alignment.py). Ribbon: blue = growth, gold = challenge complete.">
        <Card className="flex flex-wrap items-end justify-center gap-4">
          {BADGES.map((d) => (
            <Image key={d} src={`/art/badges/badge-${d}.svg`} alt={`Day ${d} badge`} width={150} height={138} unoptimized />
          ))}
          <Image src="/art/brand/trophy.svg" alt="Trophy" width={110} height={120} unoptimized />
          <Image src="/art/brand/flame.svg" alt="Flame" width={90} height={117} unoptimized />
        </Card>
      </Section>

      <Section title="Navigation" hint="Floating bar, solid surface (no glass). Active = pill + bolder label + aria-current.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="mx-auto w-full max-w-[390px] rounded-xl bg-canvas p-3">
            <BottomNavView pathname="/" />
          </div>
          <div className="mx-auto w-full max-w-[390px] rounded-xl bg-canvas p-3">
            <BottomNavView pathname="/challenge/current" />
          </div>
        </div>
      </Section>
    </div>
  );
}
