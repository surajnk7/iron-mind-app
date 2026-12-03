import type { DateKey } from "./dates";

export type { DateKey };

export type ChallengeTier = 100 | 200 | 365 | 1000;

/** Shared by Pause and Restore (the reference screens list the same five). */
export const REASONS = ["Family Event", "Exam", "Travel", "Illness", "Other"] as const;
export type Reason = (typeof REASONS)[number];

/**
 * A habit counts on day `d` when createdOn <= d < archivedOn (archivedOn is the first day it no
 * longer counts). History is never rewritten: past days keep the habit list they had.
 *
 * Callers choose the dates. To keep today's already-earned progress stable, the store sets
 * `createdOn` / `archivedOn` to TOMORROW when a habit is added or archived after today's progress
 * (Phase 9). The engine only reads the dates.
 */
export interface Habit {
  id: string;
  createdOn: DateKey;
  archivedOn?: DateKey;
}

/** What the user ticked on a day. The day's habit list is derived from Habit dates, never stored. */
export interface DailyEntry {
  date: DateKey;
  completedHabitIds: string[];
}

/** A single planned day off, created the day before. Freezes the streak: nothing breaks, nothing advances. */
export interface Pause {
  /** Always createdOn + 1 (decision Q10). */
  date: DateKey;
  reason: Reason;
  /** Day the pause was created: its calendar month is charged against the 1-per-month quota. */
  createdOn: DateKey;
}

/** Streak rescue for the single day missed yesterday. */
export interface Restore {
  missedDate: DateKey;
  /** Day the restore was used (always missedDate + 1): its month is charged against the quota. */
  usedOn: DateKey;
  reason: Reason;
  /** Extra study session owed on a Saturday/Sunday after the restore. Never penalised if skipped. */
  compensation: { dueDate: DateKey; completedOn?: DateKey };
}

/** The user tapped "Start Now" for a challenge tier. */
export interface ChallengeStart {
  tier: ChallengeTier;
  startedOn: DateKey;
}

export interface EngineInput {
  /** First day that counts (onboarding day). Earlier days are never "missed". */
  startDate: DateKey;
  habits: Habit[];
  entries: DailyEntry[];
  pauses: Pause[];
  restores: Restore[];
  challengeStarts: ChallengeStart[];
}

export type DayStatus =
  | "success" // requirement met: +1
  | "open" // today, requirement not met yet (no effect on streak)
  | "missed" // day ended below requirement: streak broke
  | "paused" // planned day off: neutral
  | "restored" // missed day rescued: neutral (adds nothing)
  | "at-risk"; // yesterday missed, restore still possible: streak held

export type Intensity = 0 | 1 | 2 | 3 | 4;

export interface DayRecord {
  date: DateKey;
  status: DayStatus;
  completed: number;
  total: number;
  required: number;
  /** Calendar heat level, relative to that day's habit count (decision Q13). Always 0 on a paused day. */
  level: Intensity;
  /** Every habit that counted that day was ticked (needs at least the 2-habit minimum). Never true on a paused day. */
  perfect: boolean;
}

export interface Recovery {
  missedDate: DateKey;
  streakAtStake: number;
  /** false once this month's restore is used: the streak has already broken. */
  canRestore: boolean;
  blockedBy: "quota-used" | null;
  /** Last local day on which the restore can be used (= today). */
  expiresOn: DateKey;
}

export type ChallengeStatus = "not-started" | "active" | "awaiting-start" | "all-complete";

export interface ChallengeState {
  status: ChallengeStatus;
  activeTier: ChallengeTier | null;
  /** The tier the user can start right now. null while one is active, and once all four are complete. */
  offeredTier: ChallengeTier | null;
  completed: { tier: ChallengeTier; completedOn: DateKey }[];
  /** Equals the current streak while a challenge is active (cumulative across tiers, decision Q2). */
  progress: number | null;
  length: number | null;
  /** Floor of progress / length, so it never reads 100 before completion. */
  percent: number | null;
}

export interface EarnedMilestone {
  day: number;
  achievedOn: DateKey;
}

export interface Evaluation {
  today: DateKey;
  startDate: DateKey;
  /** false when today is before the start date. */
  started: boolean;
  /** startDate..today inclusive. */
  days: DayRecord[];
  todayRecord: DayRecord | null;
  streak: {
    current: number;
    best: number;
    /** While a restore is possible: what the streak reads if restored (held streak, +1 if today already succeeded). */
    ifRestored: number | null;
    /** While a restore is possible: what it falls to if NOT restored (1 if today already succeeded, else 0). */
    ifNotRestored: number | null;
  };
  recovery: Recovery | null;
  totals: { completedDays: number; perfectDays: number };
  challenge: ChallengeState;
  milestones: EarnedMilestone[];
  /** Milestone days not yet earned, ascending. */
  nextMilestones: number[];
  breaks: { date: DateKey; streakLost: number }[];
  /** A pause already scheduled for a future day (tomorrow), if any. */
  upcomingPause: DateKey | null;
  /** Habits still to tick today to meet the requirement (0 when met, paused, or not started). */
  remainingToday: number;
  /** Counts of input records the engine ignored, so corrupt or imported data is visible, never silent. */
  diagnostics: {
    invalidEntryDates: number;
    futureEntries: number;
    beforeStartEntries: number;
    ignoredHabits: number;
    ignoredHabitIds: number;
    ignoredRestores: number;
    ignoredPauses: number;
    /** Past days (not paused) that had fewer than 2 active habits: impossible in the app, so this flags imported or corrupt data. */
    daysBelowMinHabits: number;
  };
}
