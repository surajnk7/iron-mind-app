"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock, History, ShieldCheck } from "lucide-react";
import { FocusScreen, useGoBack } from "@/components/shell/focus-screen";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/features/settings/format";
import type { Reason } from "@/domain/types";
import { appStore, useApp, useEvaluation } from "@/state/app-store";
import { buildRecoveryView, formatRemaining, msUntilLocalMidnight, nextMonthStart, shortDay } from "./model";
import { ReasonPicker } from "./reason-picker";
import { useNow } from "./use-now";
import { nextWeekendDay } from "@/domain/dates";

const ERRORS: Record<string, string> = {
  "reason-required": "Choose a reason to continue.",
  "nothing-to-restore": "There is nothing to restore right now.",
  "quota-used": "This month's restore is already used.",
  "not-started": "Your journey hasn't started yet.",
  "save-failed": "Couldn't save that. Please try again.",
  "not-onboarded": "Finish setting up first.",
};

export function RestoreScreen() {
  const goBack = useGoBack();
  const status = useApp((s) => s.status);
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const ev = useEvaluation();
  const now = useNow();
  const [reason, setReason] = useState<Reason | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ streak: number; due: string } | null>(null);

  const view = useMemo(() => (ev && data.user ? buildRecoveryView(data, ev, today) : null), [ev, data, today]);

  if (status === "loading" || (status === "ready" && !view)) return <FocusScreen><div aria-busy="true" aria-label="Loading" className="mt-10 h-64 animate-pulse rounded-lg bg-tint" /></FocusScreen>;
  if (!view) return <FocusScreen><p className="mt-10 text-body text-muted">Your data can&apos;t be read right now. Open Settings to recover it.</p></FocusScreen>;

  if (done) {
    return (
      <FocusScreen>
        <div className="flex flex-1 flex-col items-center text-center">
          <span aria-hidden className="mt-6 grid size-28 place-items-center rounded-full bg-tint-green text-tint-green-ink">
            <Check size={48} strokeWidth={3} />
          </span>
          <h1 className="mt-6 text-h1 font-extrabold text-navy">Streak restored</h1>
          <p className="mt-2 max-w-[19rem] text-body text-muted">Your {done.streak}-day streak is safe and yesterday is marked as recovered.</p>
          <p className="mt-4 max-w-[19rem] rounded-md bg-tint p-3 text-caption text-navy">
            Next: an extra study session on a Saturday or Sunday ({done.due} is the first). It stays on your list until you do it, with no penalty for taking longer.
          </p>
          <div className="mt-auto w-full pt-8">
            <Button asChild className="w-full">
              <Link href="/">
                Continue
                <ArrowRight aria-hidden size={18} />
              </Link>
            </Button>
          </div>
        </div>
      </FocusScreen>
    );
  }

  const st = view.restore.state;

  if (st.kind !== "available") {
    const msg =
      st.kind === "used"
        ? `This month's restore is already used${st.usedOn ? ` (on ${formatDay(st.usedOn)})` : ""}. It's available again on ${formatDay(st.resetsOn)}.`
        : st.kind === "not-started"
          ? "Your journey hasn't started yet, so there is nothing to restore."
          : "You haven't missed a day, so there is nothing to restore. Your streak is safe.";
    return (
      <FocusScreen>
        <div className="flex flex-1 flex-col items-center text-center">
          <span aria-hidden className="mt-6 grid size-28 place-items-center rounded-full bg-tint text-brand">
            <History size={48} strokeWidth={1.8} />
          </span>
          <h1 className="mt-6 text-h1 font-extrabold text-navy">Restore Streak</h1>
          <p role="status" className="mt-2 max-w-[19rem] text-body text-muted">{msg}</p>
          <div className="mt-auto w-full pt-8">
            <Button className="w-full" onClick={goBack}>Back</Button>
          </div>
        </div>
      </FocusScreen>
    );
  }

  const remaining = now ? formatRemaining(msUntilLocalMidnight(now)) : null;

  function confirm() {
    if (st.kind !== "available") return;
    const res = appStore.getState().restoreStreak(reason);
    if (res.ok) setDone({ streak: st.streakAtStake, due: shortDay(nextWeekendDay(today)) });
    else setError(ERRORS[res.code] ?? "Couldn't restore the streak.");
  }

  return (
    <FocusScreen>
      <div className="flex flex-1 flex-col">
        <div className="flex flex-col items-center text-center">
          <span aria-hidden className="grid size-28 place-items-center rounded-full bg-tint text-brand">
            <History size={52} strokeWidth={1.8} />
          </span>
          <h1 className="mt-5 text-h1 font-extrabold text-navy">Restore Streak</h1>
          <p className="mt-2 max-w-[19rem] text-body text-muted">You missed {shortDay(st.missedDate)}. You can restore your streak within 24 hours.</p>
        </div>

        <div className="mt-5 rounded-lg border border-line bg-tint p-4 text-center" role="timer" aria-label="Time remaining to restore">
          <p className="text-caption text-muted">Time remaining</p>
          <p className="tnum text-h1 font-extrabold text-brand" data-testid="time-remaining">{remaining ?? "…"}</p>
        </div>

        <div className="mt-5">
          <ReasonPicker name="restore-reason" value={reason} onChange={(r) => { setReason(r); setError(null); }} />
        </div>

        <ul className="mt-5 space-y-2 text-caption text-muted" aria-label="What restoring does">
          <li className="flex gap-2"><ShieldCheck aria-hidden size={16} className="mt-0.5 shrink-0 text-brand" />Your {st.streakAtStake}-day streak and challenge progress are preserved.</li>
          <li className="flex gap-2"><Check aria-hidden size={16} className="mt-0.5 shrink-0 text-brand" />{shortDay(st.missedDate)} is marked as recovered; it doesn&apos;t add to your streak.</li>
          <li className="flex gap-2"><Clock aria-hidden size={16} className="mt-0.5 shrink-0 text-brand" />You&apos;ll owe an extra study session on a Saturday or Sunday. No deadline, no penalty.</li>
        </ul>
        <p className="mt-3 text-caption text-muted">You can restore 1 time per month. The next one is on {formatDay(nextMonthStart(today))}.</p>

        {error && <p role="alert" className="mt-4 rounded-md bg-danger-soft p-3 text-caption text-navy">{error}</p>}

        <div className="mt-auto space-y-2 pt-8">
          <Button className="w-full" disabled={!reason} aria-describedby={reason ? undefined : "restore-hint"} onClick={confirm}>Restore Streak</Button>
          {!reason && <p id="restore-hint" className="text-center text-caption text-muted">Choose a reason to continue.</p>}
          <Button variant="ghost" size="md" className="w-full" onClick={goBack}>Cancel</Button>
        </div>
      </div>
    </FocusScreen>
  );
}
