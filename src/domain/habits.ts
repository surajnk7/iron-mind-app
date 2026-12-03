import { addDays, compareDates, eachDay, type DateKey } from "./dates";
import { MIN_HABITS } from "./rules";
import type { Habit } from "./types";

/**
 * Habit-list rules (confirmed decisions):
 *   - At least MIN_HABITS (2) habits must be active at all times, so "max(2, ...)" is always reachable.
 *   - Additions and removals take effect TOMORROW. Today's habit list and progress never change
 *     once the day has started. (Initial onboarding habits are the one exception: they start on
 *     the start date, because no day has begun yet.)
 *   - History is never rewritten: a removed habit keeps counting on the days it was active.
 *
 * Pure helpers over any habit shape that extends `Habit`, so storage can add name/icon.
 */
export const isActiveOn = (h: Habit, day: DateKey): boolean =>
  compareDates(h.createdOn, day) <= 0 && (h.archivedOn === undefined || compareDates(day, h.archivedOn) < 0);

export const activeOn = <H extends Habit>(habits: readonly H[], day: DateKey): H[] => habits.filter((h) => isActiveOn(h, day));

export interface PendingChanges<H extends Habit> {
  /** Added today, they start tomorrow. */
  starting: H[];
  /** Removed today, they stop counting tomorrow. */
  ending: H[];
}

export function pendingChanges<H extends Habit>(habits: readonly H[], today: DateKey): PendingChanges<H> {
  const tomorrow = addDays(today, 1);
  return {
    starting: habits.filter((h) => compareDates(h.createdOn, today) > 0),
    ending: habits.filter((h) => h.archivedOn === tomorrow && isActiveOn(h, today)),
  };
}

export type HabitChangeError =
  | "duplicate-id"
  | "not-found"
  | "already-removed"
  | "removal-pending"
  | "nothing-pending"
  | "min-habits";
export type HabitChange<H extends Habit> = { ok: true; habits: H[] } | { ok: false; code: HabitChangeError };

/** Add a habit: it starts tomorrow, whatever `createdOn` the caller passed. */
export function addHabit<H extends Habit>(habits: readonly H[], habit: H, today: DateKey): HabitChange<H> {
  if (habits.some((h) => h.id === habit.id)) return { ok: false, code: "duplicate-id" };
  const { archivedOn: _drop, ...rest } = habit;
  void _drop;
  return { ok: true, habits: [...habits, { ...rest, createdOn: addDays(today, 1) } as H] };
}

/**
 * Remove a habit: it stops counting tomorrow. A habit that was only added today (not started yet)
 * is simply dropped, since it never counted. Refused if it would leave fewer than 2 active tomorrow.
 */
export function removeHabit<H extends Habit>(habits: readonly H[], id: string, today: DateKey): HabitChange<H> {
  const tomorrow = addDays(today, 1);
  const target = habits.find((h) => h.id === id);
  if (!target) return { ok: false, code: "not-found" };
  if (compareDates(target.createdOn, today) > 0) {
    const next = habits.filter((h) => h.id !== id);
    return activeOn(next, tomorrow).length < MIN_HABITS ? { ok: false, code: "min-habits" } : { ok: true, habits: next };
  }
  if (target.archivedOn !== undefined) {
    return { ok: false, code: compareDates(target.archivedOn, today) <= 0 ? "already-removed" : "removal-pending" };
  }
  const next = habits.map((h) => (h.id === id ? { ...h, archivedOn: tomorrow } : h));
  return activeOn(next, tomorrow).length < MIN_HABITS ? { ok: false, code: "min-habits" } : { ok: true, habits: next };
}

/** Undo a removal made today (before it took effect). */
export function cancelRemoval<H extends Habit>(habits: readonly H[], id: string, today: DateKey): HabitChange<H> {
  const target = habits.find((h) => h.id === id);
  if (!target) return { ok: false, code: "not-found" };
  if (target.archivedOn !== addDays(today, 1)) return { ok: false, code: "nothing-pending" };
  return { ok: true, habits: habits.map((h) => (h.id === id ? omitArchived(h) : h)) };
}

function omitArchived<H extends Habit>(h: H): H {
  const { archivedOn: _a, ...rest } = h;
  void _a;
  return rest as H;
}

export interface HabitRuleReport {
  /** Past days (start..today) with fewer than 2 active habits. */
  daysBelowMinimum: DateKey[];
  /** Fewer than 2 will be active tomorrow (so the user could not succeed tomorrow). */
  tomorrowBelowMinimum: boolean;
  /** Today has fewer than 2 active habits. */
  todayBelowMinimum: boolean;
}

/** Used by import validation and diagnostics. Does not look at pauses. */
export function habitRuleReport(habits: readonly Habit[], startDate: DateKey, today: DateKey): HabitRuleReport {
  const days = compareDates(today, startDate) >= 0 ? eachDay(startDate, today) : [];
  const daysBelowMinimum = days.filter((d) => activeOn(habits, d).length < MIN_HABITS);
  return {
    daysBelowMinimum,
    todayBelowMinimum: activeOn(habits, today).length < MIN_HABITS,
    tomorrowBelowMinimum: activeOn(habits, addDays(today, 1)).length < MIN_HABITS,
  };
}
