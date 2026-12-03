import { addDays, dayOfWeek, type DateKey } from "@/domain/dates";
import { canCompleteCompensation, compensations, type CompensationStatus } from "@/domain/actions";
import { effectiveRestores, pauseQuota, restoreQuota, type Quota } from "@/domain/quotas";
import type { Evaluation } from "@/domain/types";
import type { AppData } from "@/storage/schema";

/* --------------------------------------------------------------- the clock */

/** Milliseconds from `now` until the next local midnight: the end of the 24-hour restore window. */
export function msUntilLocalMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, next.getTime() - now.getTime());
}

/** "23h 45m", "45m", or "under a minute". Rounds up so it never reads 0 while time is left. */
export function formatRemaining(ms: number): string {
  if (ms <= 0) return "0m";
  const totalMin = Math.ceil(ms / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

/* ------------------------------------------------------------------ labels */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
/** "Sat 17 Oct" */
export const shortDay = (d: DateKey) => `${WEEKDAYS[dayOfWeek(d)]} ${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
/** First day of the month after `d`, when unused quota starts fresh. */
export function nextMonthStart(d: DateKey): DateKey {
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7));
  return m === 12 ? `${y + 1}-01-01` : `${String(y).padStart(4, "0")}-${String(m + 1).padStart(2, "0")}-01`;
}

/* --------------------------------------------------------------- the model */

export type RestoreState =
  | { kind: "available"; missedDate: DateKey; streakAtStake: number }
  | { kind: "used"; resetsOn: DateKey; usedOn: DateKey | null }
  | { kind: "nothing" }
  | { kind: "not-started" };

export type PauseState =
  | { kind: "available"; date: DateKey }
  | { kind: "scheduled"; date: DateKey }
  | { kind: "used"; resetsOn: DateKey }
  | { kind: "not-started" };

export interface SessionRow {
  missedDate: DateKey;
  restoredOn: DateKey;
  status: CompensationStatus;
  dueDate: DateKey;
  windowEnd: DateKey;
  completedOn: DateKey | null;
  /** Today is a Saturday or Sunday after the restore, and it is still pending. */
  canCompleteToday: boolean;
}

export interface RecoveryView {
  restore: { quota: Quota; state: RestoreState };
  pause: { quota: Quota; state: PauseState };
  sessions: SessionRow[];
  pendingSessions: number;
}

export function buildRecoveryView(data: AppData, ev: Evaluation, today: DateKey): RecoveryView {
  const rq = restoreQuota(data.restores, today);
  const pq = pauseQuota(data.pauses, today);
  const valid = effectiveRestores(data.restores, today).valid;

  let restoreState: RestoreState;
  if (!ev.started) restoreState = { kind: "not-started" };
  else if (ev.recovery?.canRestore) restoreState = { kind: "available", missedDate: ev.recovery.missedDate, streakAtStake: ev.recovery.streakAtStake };
  else if (rq.available <= 0) restoreState = { kind: "used", resetsOn: nextMonthStart(today), usedOn: valid.filter((r) => r.usedOn.startsWith(rq.month)).at(-1)?.usedOn ?? null };
  else restoreState = { kind: "nothing" };

  const tomorrow = addDays(today, 1);
  let pauseState: PauseState;
  if (!ev.started) pauseState = { kind: "not-started" };
  else if (ev.upcomingPause === tomorrow) pauseState = { kind: "scheduled", date: tomorrow };
  else if (pq.available <= 0) pauseState = { kind: "used", resetsOn: nextMonthStart(today) };
  else pauseState = { kind: "available", date: tomorrow };

  const usedOn = new Map(valid.map((r) => [r.missedDate, r.usedOn]));
  const sessions = compensations(data.restores, today)
    .map((c): SessionRow => {
      const doneOn = valid.find((r) => r.missedDate === c.missedDate)?.compensation?.completedOn ?? null;
      return { missedDate: c.missedDate, restoredOn: usedOn.get(c.missedDate) ?? c.missedDate, status: c.status, dueDate: c.dueDate, windowEnd: c.windowEnd, completedOn: doneOn, canCompleteToday: canCompleteCompensation(data.restores, c.missedDate, today) };
    })
    // pending first (oldest first), then finished ones this month
    .filter((s) => s.status !== "done" || s.completedOn?.startsWith(today.slice(0, 7)) === true)
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || a.missedDate.localeCompare(b.missedDate));

  return { restore: { quota: rq, state: restoreState }, pause: { quota: pq, state: pauseState }, sessions, pendingSessions: sessions.filter((s) => s.status !== "done").length };
}

/** Human line for one weekend session. Never punitive: late just means "still to do". */
export function sessionText(s: SessionRow): string {
  switch (s.status) {
    case "done":
      return `Done on ${shortDay(s.completedOn ?? s.dueDate)}`;
    case "upcoming":
      return s.dueDate === s.windowEnd ? `Due ${shortDay(s.dueDate)}` : `Due ${shortDay(s.dueDate)} or ${shortDay(s.windowEnd)}`;
    case "due":
      return "Due this weekend";
    case "overdue":
      return "Still to do. Any Saturday or Sunday works, no penalty.";
  }
}
