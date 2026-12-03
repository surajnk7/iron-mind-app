/**
 * Test-only builders. Not imported by app code.
 *
 * A log is described by `counts`: counts[i] = how many habits were ticked on day i
 * (the first n ids), so a scenario reads like the spec's examples.
 */
import { addDays, type DateKey } from "./dates";
import type { ChallengeStart, DailyEntry, EngineInput, Habit, Pause, Restore } from "./types";

/** 2026-01-01 is a Thursday. */
export const START: DateKey = "2026-01-01";
export const IDS = ["cyber", "dsa", "workout", "news", "reading", "english", "meditation", "projects"] as const;

/** Day `i` of the log (0 = START). */
export const d = (i: number): DateKey => addDays(START, i);

export const habits = (n: number, createdOn: DateKey = START): Habit[] =>
  IDS.slice(0, n).map((id) => ({ id, createdOn }));

export function entries(counts: readonly number[], ids: readonly string[] = IDS): DailyEntry[] {
  return counts.map((n, i) => ({ date: d(i), completedHabitIds: ids.slice(0, n) as string[] }));
}

/** `n` consecutive days with `k` habits ticked each. */
export const run = (n: number, k = 2): number[] => Array.from({ length: n }, () => k);

export interface LogOptions {
  counts?: readonly number[];
  habitCount?: number;
  habits?: Habit[];
  entries?: DailyEntry[];
  pauses?: Pause[];
  restores?: Restore[];
  challengeStarts?: ChallengeStart[];
  startDate?: DateKey;
}

export function makeLog(o: LogOptions = {}): EngineInput {
  return {
    startDate: o.startDate ?? START,
    habits: o.habits ?? habits(o.habitCount ?? 4),
    entries: o.entries ?? entries(o.counts ?? []),
    pauses: o.pauses ?? [],
    restores: o.restores ?? [],
    challengeStarts: o.challengeStarts ?? [],
  };
}

export const restore = (missed: number, reason: Restore["reason"] = "Travel"): Restore => ({
  missedDate: d(missed),
  usedOn: d(missed + 1),
  reason,
  compensation: { dueDate: d(missed + 1) },
});

export const pause = (day: number, reason: Pause["reason"] = "Travel"): Pause => ({
  date: d(day),
  createdOn: d(day - 1),
  reason,
});

export const start = (tier: ChallengeStart["tier"], day = 0): ChallengeStart => ({ tier, startedOn: d(day) });

/** Recursively freeze, so any accidental mutation by the engine throws. */
export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as object)) deepFreeze(v);
  }
  return value;
}
