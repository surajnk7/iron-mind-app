"use client";

import { useMemo } from "react";
import Link from "next/link";
import { CalendarCheck, CalendarOff, History, LifeBuoy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { appStore, useApp, useEvaluation } from "@/state/app-store";
import { buildRecoveryView, sessionText, shortDay, type PauseState, type RestoreState } from "./model";

function restoreLine(s: RestoreState): string {
  switch (s.kind) {
    case "available":
      return `${shortDay(s.missedDate)} can be restored until midnight.`;
    case "used":
      return `Used this month. Resets ${shortDay(s.resetsOn)}.`;
    case "nothing":
      return "Nothing to restore right now.";
    case "not-started":
      return "Available once your journey starts.";
  }
}

function pauseLine(s: PauseState): string {
  switch (s.kind) {
    case "available":
      return `Take a planned day off tomorrow (${shortDay(s.date)}).`;
    case "scheduled":
      return `Scheduled for ${shortDay(s.date)}. Your streak is safe.`;
    case "used":
      return `Used this month. Resets ${shortDay(s.resetsOn)}.`;
    case "not-started":
      return "Available once your journey starts.";
  }
}

/** Settings > Recovery Tools: the monthly restore and pause, plus any weekend sessions still owed. */
export function RecoveryTools() {
  const status = useApp((s) => s.status);
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const ev = useEvaluation();

  const view = useMemo(() => (ev && status === "ready" && data.user ? buildRecoveryView(data, ev, today) : null), [ev, status, data, today]);
  if (!view) return null;

  const { restore, pause, sessions } = view;
  const restoreCanStart = restore.state.kind === "available";
  const pauseCanStart = pause.state.kind === "available";

  return (
    <section id="recovery" aria-label="Recovery tools">
      <Card pad="lg" className="space-y-5">
        <div className="flex items-start gap-3">
          <IconCircle icon={LifeBuoy} />
          <div className="min-w-0">
            <p className="text-body font-bold text-navy">
              <span data-testid="restore-quota">Restore: {restore.quota.available}/{restore.quota.limit}</span>
              <span aria-hidden className="mx-2 text-line-strong">
                ·
              </span>
              <span data-testid="pause-quota">Pause: {pause.quota.available}/{pause.quota.limit}</span>
            </p>
            <p className="mt-0.5 text-caption text-muted">Each can be used once a month. They reset on the 1st.</p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-lg border border-line bg-tint p-3.5">
            <History aria-hidden size={20} className="shrink-0 text-brand" />
            <div className="min-w-0 flex-1">
              <p className="text-h3 font-bold text-navy">Restore streak</p>
              <p className="text-caption text-muted" data-testid="restore-line">
                {restoreLine(restore.state)}
              </p>
            </div>
            {restoreCanStart && (
              <Button asChild size="sm">
                <Link href="/restore">Restore</Link>
              </Button>
            )}
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-line bg-tint p-3.5">
            <CalendarOff aria-hidden size={20} className="shrink-0 text-brand" />
            <div className="min-w-0 flex-1">
              <p className="text-h3 font-bold text-navy">Pause tomorrow</p>
              <p className="text-caption text-muted" data-testid="pause-line">
                {pauseLine(pause.state)}
              </p>
            </div>
            {pauseCanStart && (
              <Button asChild size="sm">
                <Link href="/pause">Pause</Link>
              </Button>
            )}
          </div>
        </div>

        {sessions.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-h3 font-bold text-navy">Weekend sessions</h3>
            <ul className="space-y-3">
              {sessions.map((s) => (
                <li key={s.missedDate} data-testid="weekend-session" className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3.5">
                  <CalendarCheck aria-hidden size={20} className={s.status === "done" ? "shrink-0 text-tint-green-ink" : "shrink-0 text-brand"} />
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-bold text-navy">Session for {shortDay(s.missedDate)}</p>
                    <p className="text-caption text-muted">{sessionText(s)}</p>
                    {s.status !== "done" && !s.canCompleteToday && <p className="mt-0.5 text-micro text-muted">You can mark it done on a Saturday or Sunday.</p>}
                  </div>
                  {s.status !== "done" && s.canCompleteToday && (
                    <Button size="sm" onClick={() => appStore.getState().completeCompensation(s.missedDate)}>
                      Mark done
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </section>
  );
}
