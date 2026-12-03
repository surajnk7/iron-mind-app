import type { ChallengeTier, Intensity } from "./types";

/** Locked product rules (spec §3, decisions Q1-Q14). Change them here and nowhere else. */
export const MIN_REQUIRED = 2;
/** Active habits a user must always have (onboarding, settings, imports), so the daily threshold can be met. */
export const MIN_HABITS = 2;
export const SUCCESS_RATIO = 0.5;
export const RESTORES_PER_MONTH = 1;
export const PAUSES_PER_MONTH = 1;

/** Sequential: each unlocks when the previous completes. */
export const TIERS: readonly ChallengeTier[] = [100, 200, 365, 1000];
export const MILESTONE_DAYS: readonly number[] = [7, 30, 50, 100, 200, 365, 1000];

/**
 * Habits that must be ticked for a day to succeed: at least 50%, rounded up, never below 2.
 * 2->2, 3->2, 4->2, 5->3, 6->3, 7->4, 8->4. (Fewer than 2 habits can never succeed; the UI
 * enforces the 2-habit minimum, decision Q3.)
 */
export const requiredFor = (totalHabits: number): number =>
  Math.max(MIN_REQUIRED, Math.ceil(Math.max(0, totalHabits) * SUCCESS_RATIO));

/**
 * Calendar heat level, relative to the day's habit count (decision Q13). For 4 habits this equals
 * the spec's absolute levels (1, 2, 3, 4 ticks), and it scales for other habit counts.
 */
export function intensityFor(completed: number, total: number): Intensity {
  if (completed <= 0 || total <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((4 * completed) / total))) as Intensity;
}

export const nextTier = (tier: ChallengeTier): ChallengeTier | null => {
  const i = TIERS.indexOf(tier);
  return i >= 0 && i < TIERS.length - 1 ? TIERS[i + 1] : null;
};
