import { addDays, compareDates, eachDay, isDateKey, monthOf, type DateKey } from "./dates";
import { effectivePauses, effectiveRestores } from "./quotas";
import { intensityFor, MILESTONE_DAYS, MIN_HABITS, MIN_REQUIRED, nextTier, requiredFor, TIERS } from "./rules";
import type {
  ChallengeStart,
  ChallengeState,
  ChallengeTier,
  DayRecord,
  DayStatus,
  EarnedMilestone,
  EngineInput,
  Evaluation,
  Recovery,
} from "./types";

/**
 * The whole product rule set in one pure function.
 *
 *   evaluate(log, today) -> streak, best, challenge, milestones, calendar, recovery state
 *
 * Nothing is stored or mutated: streak, progress and totals are RE-DERIVED from the day-by-day
 * log every time, so a counter can never drift out of sync with the history (and an imported
 * backup is judged by the same rules as live data). The clock is a parameter, never read here.
 *
 * Day rules (spec §3, decisions Q1-Q14):
 *   success   met the requirement (>= max(2, ceil(50%)) habits)      streak +1, today counts at once
 *   paused    planned day off                                          neutral, even if habits were ticked
 *   restored  missed day rescued                                       neutral, adds nothing
 *   at-risk   YESTERDAY missed, streak > 0, restore still possible     streak held, no break yet
 *   missed    anything else in the past                                streak -> 0 (best is kept)
 *   open      today, requirement not met yet                           no effect
 */
export function evaluate(input: EngineInput, today: DateKey): Evaluation {
  if (!isDateKey(today)) throw new RangeError(`Invalid today: ${String(today)}`);
  if (!isDateKey(input.startDate)) throw new RangeError(`Invalid startDate: ${String(input.startDate)}`);
  const startDate = input.startDate;
  const started = compareDates(today, startDate) >= 0;
  const diagnostics: Evaluation["diagnostics"] = {
    invalidEntryDates: 0,
    futureEntries: 0,
    beforeStartEntries: 0,
    ignoredHabits: 0,
    ignoredHabitIds: 0,
    ignoredRestores: 0,
    ignoredPauses: 0,
    daysBelowMinHabits: 0,
  };

  // ---- habits: valid, unique ids only
  const seen = new Set<string>();
  const habits = input.habits.filter((h) => {
    const ok =
      typeof h?.id === "string" &&
      h.id !== "" &&
      !seen.has(h.id) &&
      isDateKey(h.createdOn) &&
      (h.archivedOn === undefined || isDateKey(h.archivedOn));
    if (ok) seen.add(h.id);
    return ok;
  });
  diagnostics.ignoredHabits = input.habits.length - habits.length;

  // ---- entries: merge per day, drop anything outside [startDate, today]
  const ticked = new Map<DateKey, Set<string>>();
  for (const e of input.entries) {
    if (!isDateKey(e?.date)) diagnostics.invalidEntryDates++;
    else if (compareDates(e.date, today) > 0) diagnostics.futureEntries++;
    else if (compareDates(e.date, startDate) < 0) diagnostics.beforeStartEntries++;
    else {
      const set = ticked.get(e.date) ?? new Set<string>();
      for (const id of Array.isArray(e.completedHabitIds) ? e.completedHabitIds : []) {
        if (typeof id === "string") set.add(id);
      }
      ticked.set(e.date, set);
    }
  }

  // ---- pauses / restores: only the ones the rules allow
  const rs = effectiveRestores(input.restores, today);
  const ps = effectivePauses(input.pauses, today);
  diagnostics.ignoredRestores = rs.ignored;
  diagnostics.ignoredPauses = ps.ignored;
  const restoredDates = new Set(rs.valid.map((r) => r.missedDate));
  const pausedDates = new Set(ps.valid.map((p) => p.date));
  const upcomingPause =
    ps.valid
      .map((p) => p.date)
      .filter((d) => compareDates(d, today) > 0)
      .sort(compareDates)[0] ?? null;
  const restoreFree = !rs.valid.some((r) => monthOf(r.usedOn) === monthOf(today));

  // ---- the day-by-day pass
  const yesterday = addDays(today, -1);
  const dayKeys = started ? eachDay(startDate, today) : [];
  const days: DayRecord[] = [];
  const series: number[] = []; // streak after each day, for challenges
  const earned = new Map<number, DateKey>();
  const breaks: Evaluation["breaks"] = [];
  let streak = 0;
  let best = 0;
  let completedDays = 0;
  let perfectDays = 0;
  let recovery: Recovery | null = null;

  for (const d of dayKeys) {
    const isToday = d === today;
    const active = new Set(
      habits
        .filter((h) => compareDates(h.createdOn, d) <= 0 && (h.archivedOn === undefined || compareDates(d, h.archivedOn) < 0))
        .map((h) => h.id),
    );
    const total = active.size;
    let completed = 0;
    for (const id of ticked.get(d) ?? []) {
      if (active.has(id)) completed++;
      else diagnostics.ignoredHabitIds++;
    }
    const required = requiredFor(total);
    const met = completed >= required;
    const perfect = total >= MIN_REQUIRED && completed === total;

    let status: DayStatus;
    if (pausedDates.has(d)) status = "paused";
    else if (met) status = "success";
    else if (restoredDates.has(d)) status = "restored";
    else if (isToday) status = "open";
    else if (d === yesterday && streak > 0 && restoreFree) {
      status = "at-risk"; // grace: streak held until the restore window (all of today) closes
      recovery = { missedDate: d, streakAtStake: streak, canRestore: true, blockedBy: null, expiresOn: today };
    } else {
      status = "missed";
      if (streak > 0) {
        breaks.push({ date: d, streakLost: streak });
        if (d === yesterday) {
          // would have been restorable, but this month's restore is already used
          recovery = { missedDate: d, streakAtStake: streak, canRestore: false, blockedBy: "quota-used", expiresOn: today };
        }
      }
      streak = 0;
    }

    if (status === "success") {
      completedDays++;
      if (perfect) perfectDays++;
      // While yesterday is at risk, today's success is parked: it joins the streak only if the
      // restore happens. Otherwise Home would show 49 and drop to 1 at midnight.
      const parked = isToday && recovery?.canRestore === true;
      if (!parked) streak++;
    }

    best = Math.max(best, streak);
    for (const m of MILESTONE_DAYS) if (!earned.has(m) && streak >= m) earned.set(m, d);
    series.push(streak);
    // A paused day is neutral: whatever was ticked on it earns no heat and no perfect-day credit.
    const credited = status !== "paused";
    if (total < MIN_HABITS && status !== "paused") diagnostics.daysBelowMinHabits++;
    days.push({
      date: d,
      status,
      completed,
      total,
      required,
      level: credited ? intensityFor(completed, total) : 0,
      perfect: credited && perfect,
    });
  }

  const todayRecord = days.length ? days[days.length - 1] : null;
  const todaySucceeded = todayRecord?.status === "success";
  const atRisk = recovery?.canRestore === true;

  return {
    today,
    startDate,
    started,
    days,
    todayRecord,
    streak: {
      current: streak,
      best,
      ifRestored: atRisk ? streak + (todaySucceeded ? 1 : 0) : null,
      ifNotRestored: atRisk ? (todaySucceeded ? 1 : 0) : null,
    },
    recovery,
    totals: { completedDays, perfectDays },
    challenge: computeChallenge(input.challengeStarts, startDate, today, dayKeys, series),
    milestones: [...earned].map(([day, achievedOn]): EarnedMilestone => ({ day, achievedOn })),
    nextMilestones: MILESTONE_DAYS.filter((m) => !earned.has(m)),
    breaks,
    upcomingPause,
    remainingToday:
      !todayRecord || todayRecord.status === "paused" || todayRecord.status === "success"
        ? 0
        : Math.max(0, todayRecord.required - todayRecord.completed),
    diagnostics,
  };
}

/**
 * Challenges are tiers of ONE streak (decision Q2): while a tier is active its progress IS the
 * current streak, so finishing 100 and starting 200 reads 101/200 the next day, and a broken streak
 * reads 0/200 on the same tier. A tier completes the day the streak reaches its length. Tapping
 * "Later" leaves no tier active; starting one later credits the streak already built.
 */
function computeChallenge(
  starts: readonly ChallengeStart[],
  startDate: DateKey,
  today: DateKey,
  dayKeys: readonly DateKey[],
  series: readonly number[],
): ChallengeState {
  const byDay = new Map<DateKey, ChallengeTier[]>();
  for (const s of starts) {
    if (!TIERS.includes(s?.tier) || !isDateKey(s?.startedOn) || compareDates(s.startedOn, today) > 0) continue;
    const day = compareDates(s.startedOn, startDate) < 0 ? startDate : s.startedOn;
    byDay.set(day, [...(byDay.get(day) ?? []), s.tier].sort((a, b) => a - b));
  }

  // One state object (not loose `let`s) so TypeScript keeps the real types across the loop.
  const st: { active: ChallengeTier | null; offered: ChallengeTier | null } = { active: null, offered: TIERS[0] };
  const completed: ChallengeState["completed"] = [];

  for (let i = 0; i < dayKeys.length; i++) {
    const day = dayKeys[i];
    const streak = series[i];
    const settle = () => {
      if (st.active !== null && streak >= st.active) {
        completed.push({ tier: st.active, completedOn: day });
        st.offered = nextTier(st.active);
        st.active = null;
      }
    };
    // Settle BEFORE applying starts: finishing 100 and tapping "Start 200" on the same day must
    // see the completion first, or the start would be dropped as "a challenge is still active".
    settle();
    for (const tier of byDay.get(day) ?? []) {
      if (st.active === null && tier === st.offered) {
        st.active = tier;
        st.offered = null;
        settle(); // streak already past this length: completes immediately
      }
    }
  }

  const streakNow = series.length ? series[series.length - 1] : 0;
  const { active, offered } = st;
  const status: ChallengeState["status"] =
    completed.length === TIERS.length
      ? "all-complete"
      : active !== null
        ? "active"
        : completed.length > 0
          ? "awaiting-start"
          : "not-started";
  return {
    status,
    activeTier: active,
    offeredTier: active !== null ? null : offered,
    completed,
    progress: active !== null ? streakNow : null,
    length: active,
    percent: active !== null ? Math.min(100, Math.floor((streakNow * 100) / active)) : null,
  };
}
