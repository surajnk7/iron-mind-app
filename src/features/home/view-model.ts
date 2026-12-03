import { addDays, type DateKey } from "@/domain/dates";
import { canCompleteCompensation, compensations } from "@/domain/actions";
import { activeOn } from "@/domain/habits";
import type { Evaluation } from "@/domain/types";
import type { AppData, HabitIcon } from "@/storage/schema";
import { TIERS } from "@/domain/rules";
import { HABIT_TAGLINES, quoteFor, weekdayLong, weekdayShort } from "./content";

export interface WeekDay {
  date: DateKey;
  weekday: string;
  day: number;
  label: string;
  isToday: boolean;
}

export interface HabitRow {
  id: string;
  name: string;
  icon: HabitIcon;
  tagline: string | null;
  done: boolean;
  /** Removed today: still counts today, gone tomorrow. */
  endsTomorrow: boolean;
}

export type HomeBanner =
  | { kind: "at-risk"; streakAtStake: number; ifRestored: number | null; ifNotRestored: number | null }
  | { kind: "quota-used"; streakAtStake: number }
  | { kind: "paused" }
  | { kind: "pause-tomorrow" }
  | { kind: "weekend-session"; missedDate: DateKey }
  | { kind: "not-started"; startDate: DateKey };

export interface HomeView {
  name: string;
  week: WeekDay[];
  streak: number;
  /** Gauge numerator/denominator: the active (or next offered) challenge, never more than its length. */
  gauge: { value: number; max: number; percent: number; challengeActive: boolean; offeredTier: number | null };
  quote: string;
  habits: HabitRow[];
  completed: number;
  total: number;
  required: number;
  remaining: number;
  /** "met": the day's requirement is satisfied; "open": more to do; "paused"/"inactive": nothing to tick. */
  dayState: "open" | "met" | "paused" | "inactive";
  /** Ticking is allowed (not paused, started, habits exist). */
  canTick: boolean;
  banner: HomeBanner | null;
}

/** Monday-first week containing `today` (the reference shows Mon to Sun). */
export function weekOf(today: DateKey): WeekDay[] {
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Mon = 0
  const monday = addDays(today, -dow);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return {
      date,
      weekday: weekdayShort(date),
      day: Number(date.slice(8)),
      label: `${weekdayLong(date)} ${Number(date.slice(8))}`,
      isToday: date === today,
    };
  });
}


export function buildHomeView(data: AppData, ev: Evaluation, today: DateKey): HomeView {
  const todayRec = ev.todayRecord;
  const ticked = new Set(data.entries.find((e) => e.date === today)?.completedHabitIds ?? []);
  const live = activeOn(data.habits, today);
  const tomorrow = addDays(today, 1);
  const habits: HabitRow[] = live.map((h) => ({
    id: h.id,
    name: h.name,
    icon: h.icon,
    tagline: HABIT_TAGLINES[h.id] ?? null,
    done: ticked.has(h.id),
    endsTomorrow: h.archivedOn === tomorrow,
  }));

  const ch = ev.challenge;
  const tier = ch.activeTier ?? ch.offeredTier ?? TIERS[TIERS.length - 1];
  const progress = ch.activeTier !== null ? (ch.progress ?? 0) : ch.status === "all-complete" ? tier : Math.min(ev.streak.current, tier);
  const gauge = {
    value: Math.min(progress, tier),
    max: tier,
    percent: ch.activeTier !== null ? (ch.percent ?? 0) : ch.status === "all-complete" ? 100 : Math.floor((Math.min(ev.streak.current, tier) * 100) / tier),
    challengeActive: ch.activeTier !== null,
    offeredTier: ch.offeredTier,
  };

  const paused = todayRec?.status === "paused";
  const inactive = !ev.started || habits.length === 0;
  const dayState: HomeView["dayState"] = inactive ? "inactive" : paused ? "paused" : todayRec?.status === "success" ? "met" : "open";

  let banner: HomeBanner | null = null;
  if (!ev.started) banner = { kind: "not-started", startDate: ev.startDate };
  else if (ev.recovery?.canRestore) {
    banner = { kind: "at-risk", streakAtStake: ev.recovery.streakAtStake, ifRestored: ev.streak.ifRestored, ifNotRestored: ev.streak.ifNotRestored };
  } else if (ev.recovery && ev.recovery.blockedBy === "quota-used") banner = { kind: "quota-used", streakAtStake: ev.recovery.streakAtStake };
  else if (paused) banner = { kind: "paused" };
  else if (ev.upcomingPause === tomorrow) banner = { kind: "pause-tomorrow" };
  else {
    // A restore owes one weekend session; offer it on the day it can actually be done.
    const owed = compensations(data.restores, today).find((c) => c.pending && canCompleteCompensation(data.restores, c.missedDate, today));
    if (owed) banner = { kind: "weekend-session", missedDate: owed.missedDate };
  }

  return {
    name: data.user?.name ?? "",
    week: weekOf(today),
    streak: ev.streak.current,
    gauge,
    quote: quoteFor(today),
    habits,
    completed: habits.filter((h) => h.done).length,
    total: habits.length,
    required: todayRec?.required ?? 0,
    remaining: ev.remainingToday,
    dayState,
    canTick: !inactive && !paused,
    banner,
  };
}
