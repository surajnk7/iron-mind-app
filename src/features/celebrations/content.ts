import type { ChallengeTier } from "@/domain/types";

/**
 * Milestone copy. Titles and messages are the spec's Section 4 (authoritative); the one-line
 * subtitles for Day 7, 30 and 50 come from the reference screens. The badge art carries the title.
 */
export interface MilestoneContent {
  day: number;
  title: string;
  message: string;
  /** Line under "DAY N" when no challenge was completed that day. */
  subtitle: string;
  /** Progress dots shown under the badge; the last one is this milestone. */
  checkpoints: readonly number[];
  badge: string;
}

export const MILESTONES: Readonly<Record<number, MilestoneContent>> = {
  7: { day: 7, title: "Week Warrior", message: "Seven days of consistency. Keep building.", subtitle: "One Week Complete", checkpoints: [1, 3, 5, 7], badge: "/art/badges/badge-7.svg" },
  30: { day: 30, title: "Momentum Builder", message: "Discipline is becoming a habit.", subtitle: "One Month Complete", checkpoints: [1, 10, 20, 30], badge: "/art/badges/badge-30.svg" },
  50: { day: 50, title: "Momentum Master", message: "Halfway through your first major challenge.", subtitle: "Halfway There", checkpoints: [1, 10, 25, 50], badge: "/art/badges/badge-50.svg" },
  100: { day: 100, title: "Century Champion", message: "One hundred days of showing up.", subtitle: "Century Champion", checkpoints: [1, 25, 50, 75, 100], badge: "/art/badges/badge-100.svg" },
  200: { day: 200, title: "Consistency Architect", message: "Your habits are becoming part of your identity.", subtitle: "Consistency Architect", checkpoints: [1, 50, 100, 150, 200], badge: "/art/badges/badge-200.svg" },
  365: { day: 365, title: "One Year Strong", message: "A full year of commitment.", subtitle: "One Year Strong", checkpoints: [1, 91, 183, 274, 365], badge: "/art/badges/badge-365.svg" },
  1000: { day: 1000, title: "Iron Mind", message: "Consistency has become who you are.", subtitle: "Iron Mind", checkpoints: [1, 250, 500, 750, 1000], badge: "/art/badges/badge-1000.svg" },
};

/** Spec 7.14: celebration animations only for Day Complete, Day 7, 30, 50, 100 and Challenge Completion. */
export const ANIMATED_MILESTONES: readonly number[] = [7, 30, 50, 100];

export const DAY_COMPLETE_COPY = {
  title: "Day Complete!",
  message: "You showed up. That’s what matters.",
  footnote: "Small steps every day lead to big results.",
} as const;

export const challengeName = (tier: ChallengeTier) => `${tier} Day Challenge`;
