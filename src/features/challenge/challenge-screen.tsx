"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Lock, Trophy } from "lucide-react";
import { ProgressRing } from "@/components/shared/progress-ring";
import { ScreenHeader } from "@/components/shell/screen-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionTitle } from "@/components/ui/section-title";
import { formatDay } from "@/features/settings/format";
import { appStore, useApp, useEvaluation } from "@/state/app-store";
import { MountainArt, TierMedallion } from "./art";
import { buildChallengeView, unlockHint, type ActiveChallengeView, type TierRow } from "./view-model";

export function ChallengeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="animate-pulse space-y-4">
      <div className="h-8 w-40 rounded bg-tint" />
      <div className="h-24 rounded-lg bg-tint" />
      <div className="h-40 rounded-lg bg-tint" />
      <div className="h-64 rounded-lg bg-tint" />
    </div>
  );
}

function CurrentCard({ active }: { active: ActiveChallengeView }) {
  return (
    <Link href="/challenge/current" className="block rounded-lg">
      <Card tone="wash" pad="lg" className="flex items-center gap-4">
        <ProgressRing percent={active.percent} label="Challenge progress" />
        <div className="min-w-0 flex-1">
          <p className="text-caption font-bold text-brand">Current Challenge</p>
          <p className="text-h2 font-extrabold text-navy">{active.name}</p>
          <p className="text-caption text-muted">{active.tagline}</p>
          <p className="tnum mt-2 text-caption font-semibold text-navy">
            {active.progress} / {active.tier} Days
          </p>
          <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-brand-soft">
            <div className="h-full rounded-full bg-brand" style={{ width: `${active.percent}%` }} />
          </div>
        </div>
        <ChevronRight aria-hidden size={18} className="shrink-0 text-faint" />
      </Card>
    </Link>
  );
}

function NextRow({ row, hint }: { row: TierRow; hint: string | null }) {
  return (
    <li>
      <Card tone="tint" pad="md" className="flex items-center gap-3.5">
        <TierMedallion tier={row.tier} muted />
        <div className="min-w-0 flex-1">
          <p className="text-h3 font-bold text-navy">{row.name}</p>
          <p className="text-caption text-muted">{row.tagline}</p>
          {hint && <p className="mt-0.5 text-caption font-semibold text-brand">{hint}</p>}
        </div>
        <Lock aria-hidden size={18} className="shrink-0 text-faint" />
        <span className="sr-only">Locked</span>
      </Card>
    </li>
  );
}

export function ChallengeScreen() {
  const router = useRouter();
  const status = useApp((s) => s.status);
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const ev = useEvaluation();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const view = useMemo(() => (ev && data.user ? buildChallengeView(data, ev, today) : null), [ev, data, today]);

  if (status === "loading" || (status === "ready" && !view)) return <ChallengeSkeleton />;
  if (!view) return null; // corrupt / unavailable: the banner explains and Settings offers recovery

  function start(tier: TierRow["tier"]) {
    setBusy(true);
    const res = appStore.getState().startChallenge(tier);
    if (res.ok) router.push("/challenge/current");
    else {
      setError(true);
      setBusy(false);
    }
  }

  const offeredRow = view.rows.find((r) => r.tier === view.offered) ?? null;

  return (
    <div className="space-y-6">
      <ScreenHeader title="Challenges" />

      <section aria-label="Introduction" className="relative -mt-3 overflow-hidden rounded-lg">
        <MountainArt className="absolute -right-4 bottom-0 h-28 w-44 opacity-90" />
        <div className="relative max-w-[16rem] py-2">
          <h2 className="text-h2 font-extrabold text-navy">Take on bigger goals, one step at a time.</h2>
          <p className="mt-2 text-caption text-muted">Complete your current challenge and unlock the next level.</p>
        </div>
      </section>

      {error && (
        <p role="alert" className="rounded-md bg-danger-soft p-3 text-caption text-navy">
          Couldn’t start that challenge. Please try again.
        </p>
      )}

      {view.active ? (
        <CurrentCard active={view.active} />
      ) : (
        <Card tone="wash" pad="lg" className="flex flex-col items-start gap-3">
          <p className="text-h3 font-bold text-navy">{view.status === "all-complete" ? "Every challenge complete" : view.status === "awaiting-start" ? "Ready for the next level" : "No challenge selected"}</p>
          <p className="text-body text-muted">
            {view.status === "all-complete"
              ? "You finished all four challenges. The streak goes on."
              : offeredRow
                ? `Start the ${offeredRow.tier} Day Challenge: your streak counts toward it from day one.`
                : ""}
          </p>
          {offeredRow && (
            <Button size="md" disabled={busy} onClick={() => start(offeredRow.tier)} leadingIcon={<Trophy aria-hidden size={18} />}>
              Start {offeredRow.tier} Day Challenge
            </Button>
          )}
        </Card>
      )}

      {view.completed.length > 0 && (
        <section aria-labelledby="completed-title" className="space-y-3">
          <SectionTitle as="h2" meta={`${view.completed.length} of 4`}>
            <span id="completed-title">Completed</span>
          </SectionTitle>
          <ul className="space-y-2.5">
            {view.completed.map((r) => (
              <li key={r.tier}>
                <Card pad="md" className="flex items-center gap-3.5">
                  <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-tint-green text-tint-green-ink">
                    <Check size={26} strokeWidth={3} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-h3 font-bold text-navy">{r.name}</p>
                    <p className="text-caption text-muted">Completed on {formatDay(r.completedOn)}</p>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      {view.upNext.length > 0 && (
        <section aria-labelledby="next-title" className="space-y-3">
          <SectionTitle as="h2">
            <span id="next-title">Next Challenges</span>
          </SectionTitle>
          <ul className="space-y-2.5">
            {view.upNext.map((r) => (
              <NextRow key={r.tier} row={r} hint={unlockHint(r, view.active)} />
            ))}
          </ul>
        </section>
      )}

      <Card tone="wash" pad="md" className="relative flex items-center overflow-hidden">
        <MountainArt className="absolute -left-2 bottom-0 h-[96px] w-[144px]" />
        <p className="relative ml-[112px] py-3 text-body font-bold text-brand">Bigger challenges await you!</p>
      </Card>
    </div>
  );
}
