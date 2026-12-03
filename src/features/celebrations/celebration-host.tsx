"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type { DateKey } from "@/domain/dates";
import { appStore, useApp, useEvaluation } from "@/state/app-store";
import { dayCompleteTriggered, pendingMilestones, type Celebration, type PerfectSnapshot } from "./queue";
import { buildCelebrationView } from "./view-model";

// The animation library and art only load when there is something to celebrate.
const CelebrationScreen = dynamic(() => import("./celebration-screen").then((m) => m.CelebrationScreen), { ssr: false });

/**
 * Shows the next pending celebration over the app. Order when several happen at once: Day Complete
 * first, then milestones, so the biggest moment comes last. Dismissing marks it seen (persisted),
 * so a milestone survives an app restart until it has actually been shown.
 */
export function CelebrationHost() {
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const ev = useEvaluation();

  const [prev, setPrev] = useState<PerfectSnapshot | null>(null);
  const [shownDays, setShownDays] = useState<ReadonlySet<DateKey>>(() => new Set());
  const [dayCompleteOn, setDayCompleteOn] = useState<DateKey | null>(null);

  // Detect the "not perfect -> perfect" flip while the app is open (adjusting state during render,
  // which React converges immediately; no effect needed).
  const perfect = ev?.todayRecord?.perfect;
  if (ev && perfect !== undefined && (prev === null || prev.date !== today || prev.perfect !== perfect)) {
    const next: PerfectSnapshot = { date: today, perfect };
    setPrev(next);
    if (dayCompleteTriggered(prev, next, shownDays)) setDayCompleteOn(today);
  }

  const milestones = useMemo(() => (ev && data.user ? pendingMilestones(data, ev, today) : []), [ev, data, today]);
  const showDayComplete = dayCompleteOn === today && !shownDays.has(today);
  const current = useMemo<Celebration | null>(() => (showDayComplete ? { kind: "day-complete", date: today } : (milestones[0] ?? null)), [showDayComplete, today, milestones]);

  const view = useMemo(() => (current && ev ? buildCelebrationView(current, data, ev, today) : null), [current, ev, data, today]);
  if (!current || !view) return null;

  const finish = () => {
    const s = appStore.getState();
    if (current.kind === "day-complete") {
      setShownDays((set) => new Set(set).add(current.date));
      setDayCompleteOn(null);
      return;
    }
    s.markMilestoneSeen(current.day);
    if (current.challengeTier !== null) s.markChallengeSeen(current.challengeTier);
  };

  return (
    <CelebrationScreen
      key={`${current.kind}-${current.kind === "milestone" ? current.day : current.date}`}
      view={view}
      actions={{
        onContinue: finish,
        onStartChallenge: (tier) => {
          const res = appStore.getState().startChallenge(tier as 200 | 365 | 1000);
          if (!res.ok) return false;
          finish();
          return true;
        },
      }}
    />
  );
}
