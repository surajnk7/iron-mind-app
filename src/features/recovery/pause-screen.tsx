"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, Check, Pause, Snowflake } from "lucide-react";
import { FocusScreen, useGoBack } from "@/components/shell/focus-screen";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/features/settings/format";
import type { Reason } from "@/domain/types";
import { appStore, useApp, useEvaluation } from "@/state/app-store";
import { buildRecoveryView, shortDay } from "./model";
import { ReasonPicker } from "./reason-picker";

const ERRORS: Record<string, string> = {
  "reason-required": "Choose a reason to continue.",
  "already-scheduled": "Tomorrow is already paused.",
  "quota-used": "You've used this month's pause.",
  "not-started": "Your journey hasn't started yet.",
  "save-failed": "Couldn't save that. Please try again.",
  "not-onboarded": "Finish setting up first.",
};

function Hero() {
  return (
    <span aria-hidden className="relative grid size-28 place-items-center rounded-full bg-tint text-brand">
      <Calendar size={50} strokeWidth={1.6} />
      <span className="absolute -bottom-0.5 -right-0.5 grid size-11 place-items-center rounded-full bg-brand text-white shadow-cta ring-4 ring-canvas">
        <Pause size={20} fill="currentColor" />
      </span>
    </span>
  );
}

export function PauseScreen() {
  const goBack = useGoBack();
  const status = useApp((s) => s.status);
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const ev = useEvaluation();
  const [reason, setReason] = useState<Reason | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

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
          <h1 className="mt-6 text-h1 font-extrabold text-navy">Pause scheduled</h1>
          <p className="mt-2 max-w-[19rem] text-body text-muted">{done} is paused. Your streak is safe and your challenge is frozen for the day.</p>
          <p className="mt-4 max-w-[19rem] rounded-md bg-tint p-3 text-caption text-navy">Habits are switched off that day: nothing breaks your streak, and nothing adds to it.</p>
          <div className="mt-auto w-full pt-8">
            <Button asChild className="w-full">
              <Link href="/">
                Return Home
                <ArrowRight aria-hidden size={18} />
              </Link>
            </Button>
          </div>
        </div>
      </FocusScreen>
    );
  }

  const st = view.pause.state;

  if (st.kind !== "available") {
    // Spec 5.11: "Show Limit Reached"
    const msg =
      st.kind === "scheduled"
        ? `Tomorrow (${shortDay(st.date)}) is already paused.`
        : st.kind === "used"
          ? `You've used this month's pause. It's available again on ${formatDay(st.resetsOn)}.`
          : "Your journey hasn't started yet.";
    return (
      <FocusScreen>
        <div className="flex flex-1 flex-col items-center text-center">
          <div className="mt-6"><Hero /></div>
          <h1 className="mt-6 text-h1 font-extrabold text-navy">{st.kind === "used" ? "Pause limit reached" : "Pause Challenge"}</h1>
          <p role="status" className="mt-2 max-w-[19rem] text-body text-muted">{msg}</p>
          <div className="mt-auto w-full pt-8">
            <Button className="w-full" onClick={goBack}>Back</Button>
          </div>
        </div>
      </FocusScreen>
    );
  }

  function confirm() {
    if (st.kind !== "available") return;
    const res = appStore.getState().schedulePause(reason);
    if (res.ok) setDone(shortDay(st.date));
    else setError(ERRORS[res.code] ?? "Couldn't schedule the pause.");
  }

  return (
    <FocusScreen>
      <div className="flex flex-1 flex-col">
        <div className="flex flex-col items-center text-center">
          <Hero />
          <h1 className="mt-5 text-h1 font-extrabold text-navy">Pause Challenge</h1>
          <p className="mt-2 max-w-[19rem] text-body text-muted">Planning a break? Pause your challenge for tomorrow ({shortDay(st.date)}). Your streak will be safe.</p>
        </div>

        <div className="mt-6">
          <ReasonPicker name="pause-reason" value={reason} onChange={(r) => { setReason(r); setError(null); }} />
        </div>

        <ul className="mt-5 space-y-2 text-caption text-muted" aria-label="What pausing does">
          <li className="flex gap-2"><Snowflake aria-hidden size={16} className="mt-0.5 shrink-0 text-brand" />Your streak and challenge progress are frozen for that day.</li>
          <li className="flex gap-2"><Check aria-hidden size={16} className="mt-0.5 shrink-0 text-brand" />It doesn&apos;t break your streak and it doesn&apos;t add to it. Habits are switched off.</li>
        </ul>
        <p className="mt-3 text-caption text-muted">You can pause 1 time per month.</p>

        {error && <p role="alert" className="mt-4 rounded-md bg-danger-soft p-3 text-caption text-navy">{error}</p>}

        <div className="mt-auto space-y-2 pt-8">
          <Button className="w-full" disabled={!reason} onClick={confirm}>Activate Pause</Button>
          {!reason && <p className="text-center text-caption text-muted">Choose a reason to continue.</p>}
          <Button variant="ghost" size="md" className="w-full" onClick={goBack}>Cancel</Button>
        </div>
      </div>
    </FocusScreen>
  );
}
