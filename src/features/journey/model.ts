import { addDays, compareDates, dayOfWeek, type DateKey } from "@/domain/dates";
import { activeOn } from "@/domain/habits";
import { effectivePauses, effectiveRestores } from "@/domain/quotas";
import { MILESTONE_DAYS } from "@/domain/rules";
import type { ChallengeTier, DayRecord, DayStatus, Evaluation, Intensity } from "@/domain/types";
import { MILESTONES } from "@/features/celebrations/content";
import type { AppData, HabitIcon } from "@/storage/schema";

/* ------------------------------------------------------------------ months */

export type MonthKey = string; // "YYYY-MM"

export const monthOf = (d: DateKey): MonthKey => d.slice(0, 7);

export function addMonths(m: MonthKey, n: number): MonthKey {
  const idx = Number(m.slice(0, 4)) * 12 + (Number(m.slice(5, 7)) - 1) + n;
  const y = Math.floor(idx / 12);
  return `${String(y).padStart(4, "0")}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export const monthName = (m: MonthKey) => MONTHS[Number(m.slice(5, 7)) - 1];
/** "September 2026" */
export const monthLabel = (m: MonthKey) => `${monthName(m)} ${m.slice(0, 4)}`;
/** "Sep 2026" */
export const monthShort = (m: MonthKey) => `${monthName(m).slice(0, 3)} ${m.slice(0, 4)}`;
export const weekdayName = (d: DateKey) => WEEKDAYS[dayOfWeek(d)];
/** "September 18" */
export const dayLabel = (d: DateKey) => `${monthName(monthOf(d))} ${Number(d.slice(8))}`;

/* ---------------------------------------------------------------- the grid */

export interface CalendarCell {
  date: DateKey;
  day: number;
  level: Intensity;
  status: DayStatus | "none";
  completed: number;
  total: number;
  perfect: boolean;
  isToday: boolean;
  /** Has a record: between the start date and today. Others are shown but cannot be selected. */
  selectable: boolean;
  /** Spoken label: never colour-only. */
  label: string;
}

const STATUS_WORDS: Record<DayStatus, string> = {
  success: "done",
  open: "in progress",
  missed: "missed",
  paused: "paused",
  restored: "restored",
  "at-risk": "streak at risk",
};

function cellLabel(date: DateKey, rec: DayRecord | undefined): string {
  const head = `${weekdayName(date)} ${dayLabel(date)}`;
  if (!rec) return `${head}, no data`;
  if (rec.status === "paused" || rec.status === "restored") return `${head}, ${STATUS_WORDS[rec.status]}`;
  return `${head}, ${rec.completed} of ${rec.total} habits, ${STATUS_WORDS[rec.status]}`;
}

/** Weeks (Sunday first, as in the reference) of one month; null pads the first and last week. */
export function monthGrid(month: MonthKey, ev: Evaluation, today: DateKey): (CalendarCell | null)[][] {
  const byDate = new Map(ev.days.map((d) => [d.date, d]));
  const first: DateKey = `${month}-01`;
  const lead = dayOfWeek(first);
  const cells: (CalendarCell | null)[] = Array.from({ length: lead }, () => null);
  for (let d = first; monthOf(d) === month; d = addDays(d, 1)) {
    const rec = byDate.get(d);
    cells.push({
      date: d,
      day: Number(d.slice(8)),
      level: rec?.level ?? 0,
      status: rec?.status ?? "none",
      completed: rec?.completed ?? 0,
      total: rec?.total ?? 0,
      perfect: rec?.perfect ?? false,
      isToday: d === today,
      selectable: rec !== undefined,
      label: cellLabel(d, rec),
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (CalendarCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Months the user can browse: from the month they started to this month. */
export function monthRange(ev: Evaluation, today: DateKey): { min: MonthKey; max: MonthKey } {
  const min = monthOf(compareDates(ev.startDate, today) > 0 ? today : ev.startDate);
  return { min, max: monthOf(today) };
}

export const clampMonth = (m: MonthKey, range: { min: MonthKey; max: MonthKey }): MonthKey => (m < range.min ? range.min : m > range.max ? range.max : m);

/* ------------------------------------------------------------- day detail */

export type HabitMark = "done" | "missed" | "pending" | "paused";

export interface DayHabit {
  id: string;
  name: string;
  icon: HabitIcon;
  mark: HabitMark;
}

export interface DayDetail {
  date: DateKey;
  title: string;
  weekday: string;
  state: DayStatus | "none";
  completed: number;
  total: number;
  required: number;
  habits: DayHabit[];
  /** This day was rescued by a restore. */
  restored: { usedOn: DateKey; reason: string; compensation: { dueDate: DateKey; completedOn: DateKey | null } } | null;
  /** A restore used on this day, for an earlier missed day. */
  restoreUsedHere: { missedDate: DateKey; reason: string } | null;
  pause: { reason: string; createdOn: DateKey } | null;
}

export function dayDetail(data: AppData, ev: Evaluation, date: DateKey, today: DateKey): DayDetail {
  const rec = ev.days.find((d) => d.date === date);
  const ticked = new Set(data.entries.find((e) => e.date === date)?.completedHabitIds ?? []);
  const live = rec ? activeOn(data.habits, date) : [];
  const paused = rec?.status === "paused";
  const over = date !== today; // today is still open: an unticked habit is "not yet", not "missed"

  const habits: DayHabit[] = live.map((h) => ({
    id: h.id,
    name: h.name,
    icon: h.icon,
    mark: paused ? "paused" : ticked.has(h.id) ? "done" : over ? "missed" : "pending",
  }));

  const restores = effectiveRestores(data.restores, today).valid;
  const rescued = restores.find((r) => r.missedDate === date);
  const usedHere = restores.find((r) => r.usedOn === date);
  const pause = effectivePauses(data.pauses, today).valid.find((p) => p.date === date);

  return {
    date,
    title: dayLabel(date),
    weekday: weekdayName(date),
    state: rec?.status ?? "none",
    completed: rec?.completed ?? 0,
    total: rec?.total ?? 0,
    required: rec?.required ?? 0,
    habits,
    restored: rescued ? { usedOn: rescued.usedOn, reason: rescued.reason, compensation: { dueDate: rescued.compensation.dueDate, completedOn: rescued.compensation.completedOn ?? null } } : null,
    restoreUsedHere: usedHere ? { missedDate: usedHere.missedDate, reason: usedHere.reason } : null,
    pause: pause ? { reason: pause.reason, createdOn: pause.createdOn } : null,
  };
}

/* ----------------------------------------------------------------- journey */

export interface MilestoneItem {
  day: number;
  title: string;
  earnedOn: DateKey | null;
}

export interface JourneyView {
  streak: number;
  best: number;
  perfectDays: number;
  completedDays: number;
  milestones: MilestoneItem[];
  earnedCount: number;
  challenge:
    | { kind: "active"; tier: ChallengeTier; name: string; progress: number; percent: number }
    | { kind: "none"; label: string };
}

export function buildJourneyView(ev: Evaluation): JourneyView {
  const earned = new Map(ev.milestones.map((m) => [m.day, m.achievedOn]));
  const milestones = MILESTONE_DAYS.map((day) => ({ day, title: MILESTONES[day]?.title ?? `Day ${day}`, earnedOn: earned.get(day) ?? null }));
  const ch = ev.challenge;
  return {
    streak: ev.streak.current,
    best: ev.streak.best,
    perfectDays: ev.totals.perfectDays,
    completedDays: ev.totals.completedDays,
    milestones,
    earnedCount: earned.size,
    challenge:
      ch.activeTier !== null
        ? { kind: "active", tier: ch.activeTier, name: `${ch.activeTier} Day Challenge`, progress: Math.min(ch.progress ?? 0, ch.activeTier), percent: ch.percent ?? 0 }
        : { kind: "none", label: ch.status === "all-complete" ? "All challenges complete" : ch.offeredTier ? `Start the ${ch.offeredTier} Day Challenge` : "No challenge selected" },
  };
}
