import type { DateKey } from "@/domain/dates";
import type { ChallengeTier, Evaluation } from "@/domain/types";
import type { AppData } from "@/storage/schema";

/**
 * What the app should celebrate, derived from the data (never stored):
 *  - a milestone is celebrated on the day it is earned, until the user dismisses it (then it is
 *    in `celebrations.milestonesSeen` for good, even if the streak later breaks and is rebuilt);
 *  - a completed challenge is the same screen with the trophy and the "start the next one" prompt,
 *    so a day that earns both a milestone and a challenge shows ONE combined screen;
 *  - older, never-seen items (e.g. after importing a backup) are NOT replayed: they live on Journey.
 * Day Complete is event-driven (see `dayCompleteTriggered`), not derived.
 */
export type Celebration =
  | { kind: "day-complete"; date: DateKey }
  | { kind: "milestone"; day: number; challengeTier: ChallengeTier | null };

export function pendingMilestones(data: AppData, ev: Evaluation, today: DateKey): Extract<Celebration, { kind: "milestone" }>[] {
  const seenMilestones = new Set(data.celebrations.milestonesSeen);
  const seenChallenges = new Set(data.celebrations.challengesSeen);
  const out = new Map<number, Extract<Celebration, { kind: "milestone" }>>();

  for (const c of ev.challenge.completed) {
    if (c.completedOn === today && !seenChallenges.has(c.tier)) out.set(c.tier, { kind: "milestone", day: c.tier, challengeTier: c.tier });
  }
  for (const m of ev.milestones) {
    if (m.achievedOn === today && !seenMilestones.has(m.day) && !out.has(m.day)) out.set(m.day, { kind: "milestone", day: m.day, challengeTier: null });
  }
  return [...out.values()].sort((a, b) => a.day - b.day);
}

export interface PerfectSnapshot {
  date: DateKey;
  perfect: boolean;
}

/**
 * Day Complete fires once, when today flips from "not perfect" to "perfect" while the app is
 * open. Opening the app on an already-perfect day is silent, and un-ticking then re-ticking
 * the same day does not repeat it.
 */
export function dayCompleteTriggered(prev: PerfectSnapshot | null, next: PerfectSnapshot, shown: ReadonlySet<DateKey>): boolean {
  return prev !== null && prev.date === next.date && !prev.perfect && next.perfect && !shown.has(next.date);
}
