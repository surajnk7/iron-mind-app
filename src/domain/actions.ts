import { addDays, compareDates, dayOfWeek, nextWeekendDay, type DateKey } from "./dates";
import { evaluate } from "./evaluate";
import { effectivePauses, effectiveRestores, pauseQuota, tomorrowOf } from "./quotas";
import { REASONS, type EngineInput, type Pause, type Reason, type Restore } from "./types";

/**
 * Restore and Pause: "can the user do this right now?" and "build the record to store".
 * Typed results instead of exceptions, so the UI shows a specific message for every failure.
 * Neither function stores anything: the store (Phase 3) appends the returned record.
 */
const isReason = (value: unknown): value is Reason => REASONS.includes(value as Reason);

// ------------------------------------------------------------------ restore
export type RestoreAvailability =
  | { ok: true; missedDate: DateKey; streakAtStake: number; expiresOn: DateKey }
  | { ok: false; code: "not-started" | "nothing-to-restore" | "quota-used" };

/** Is a streak restore possible today? Only yesterday's miss qualifies (the 24-hour window). */
export function restoreAvailability(input: EngineInput, today: DateKey): RestoreAvailability {
  const ev = evaluate(input, today);
  if (!ev.started) return { ok: false, code: "not-started" };
  const r = ev.recovery;
  if (!r) return { ok: false, code: "nothing-to-restore" };
  if (!r.canRestore) return { ok: false, code: "quota-used" };
  return { ok: true, missedDate: r.missedDate, streakAtStake: r.streakAtStake, expiresOn: r.expiresOn };
}

export type BuildRestoreResult =
  | { ok: true; restore: Restore }
  | { ok: false; code: "not-started" | "nothing-to-restore" | "quota-used" | "reason-required" };

export function buildRestore(input: EngineInput, today: DateKey, reason: unknown): BuildRestoreResult {
  const a = restoreAvailability(input, today);
  if (!a.ok) return a;
  if (!isReason(reason)) return { ok: false, code: "reason-required" };
  return {
    ok: true,
    restore: {
      missedDate: a.missedDate,
      usedOn: today,
      reason,
      compensation: { dueDate: nextWeekendDay(today) },
    },
  };
}

// -------------------------------------------------------------------- pause
export type PauseAvailability =
  | { ok: true; date: DateKey }
  | { ok: false; code: "not-started" | "already-scheduled" | "quota-used" };

/** A pause covers tomorrow only (decision Q10) and is charged to this calendar month. */
export function pauseAvailability(input: EngineInput, today: DateKey): PauseAvailability {
  if (compareDates(today, input.startDate) < 0) return { ok: false, code: "not-started" };
  const date = tomorrowOf(today);
  if (effectivePauses(input.pauses, today).valid.some((p) => p.date === date)) return { ok: false, code: "already-scheduled" };
  if (pauseQuota(input.pauses, today).available <= 0) return { ok: false, code: "quota-used" };
  return { ok: true, date };
}

export type BuildPauseResult =
  | { ok: true; pause: Pause }
  | { ok: false; code: "not-started" | "already-scheduled" | "quota-used" | "reason-required" };

export function buildPause(input: EngineInput, today: DateKey, reason: unknown): BuildPauseResult {
  const a = pauseAvailability(input, today);
  if (!a.ok) return a;
  if (!isReason(reason)) return { ok: false, code: "reason-required" };
  return { ok: true, pause: { date: a.date, reason, createdOn: today } };
}

// ------------------------------------------------- weekend compensation task
export type CompensationStatus = "upcoming" | "due" | "overdue" | "done";

export interface Compensation {
  missedDate: DateKey;
  dueDate: DateKey;
  /** Last day of the weekend window: a Saturday due date runs through Sunday. */
  windowEnd: DateKey;
  status: CompensationStatus;
  /** true until completed. Never expires: a late session stays pending, without penalty (decision Q8). */
  pending: boolean;
}

/**
 * The extra Saturday/Sunday study session owed after a restore. It is accountability, not a
 * penalty: it never changes the streak, and an overdue one just stays visible (decision Q8).
 */
export function compensations(restores: readonly Restore[], today: DateKey): Compensation[] {
  return effectiveRestores(restores, today).valid.map((r) => {
    const dueDate = r.compensation?.dueDate ?? nextWeekendDay(r.usedOn);
    const windowEnd = dayOfWeek(dueDate) === 6 ? addDays(dueDate, 1) : dueDate;
    const status: CompensationStatus = r.compensation?.completedOn
      ? "done"
      : compareDates(today, dueDate) < 0
        ? "upcoming"
        : compareDates(today, windowEnd) <= 0
          ? "due"
          : "overdue";
    return { missedDate: r.missedDate, dueDate, windowEnd, status, pending: status !== "done" };
  });
}

/** Completable on any Saturday or Sunday after the restore was used, with no upper bound. */
export function canCompleteCompensation(restores: readonly Restore[], missedDate: DateKey, today: DateKey): boolean {
  const r = effectiveRestores(restores, today).valid.find((x) => x.missedDate === missedDate);
  if (!r || r.compensation?.completedOn) return false;
  const dow = dayOfWeek(today);
  return (dow === 0 || dow === 6) && compareDates(today, r.usedOn) > 0;
}

/** Returns a new restores array with the task marked done, or null when it can't be completed today. */
export function completeCompensation(restores: readonly Restore[], missedDate: DateKey, today: DateKey): Restore[] | null {
  if (!canCompleteCompensation(restores, missedDate, today)) return null;
  return restores.map((r) =>
    r.missedDate === missedDate ? { ...r, compensation: { ...r.compensation, completedOn: today } } : r,
  );
}
