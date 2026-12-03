import { effectiveRestores } from "@/domain/quotas";
import type { DateKey } from "@/domain/dates";
import type { ChallengeTier, Evaluation } from "@/domain/types";
import { nextTier } from "@/domain/rules";
import type { AppData } from "@/storage/schema";
import { ANIMATED_MILESTONES, challengeName, DAY_COMPLETE_COPY, MILESTONES } from "./content";
import type { Celebration } from "./queue";

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface DayCompleteView {
  kind: "day-complete";
  streak: number;
  title: string;
  message: string;
  footnote: string;
}

export interface MilestoneView {
  kind: "milestone";
  day: number;
  headline: string;
  subtitle: string;
  title: string;
  message: string;
  badge: string;
  hero: "sparks" | "confetti" | "gauge" | "trophy" | "flame";
  /** Confetti and motion. Off for Days 200/365/1000 unless a challenge was completed (spec 7.14). */
  animated: boolean;
  challengeCompleted: boolean;
  stats: { id: "streak" | "challenge" | "perfect" | "restores"; label: string; value: string }[];
  /** The 50 / 100 gauge around the flame (Day 50) and the 100 / 100 bar (challenge complete). */
  progress: { value: number; max: number } | null;
  checkpoints: { day: number; label: string; current: boolean }[];
  /** Offered when a challenge was just completed and a next tier exists. */
  nextChallenge: { tier: ChallengeTier; label: string } | null;
  shareText: string;
}

export type CelebrationView = DayCompleteView | MilestoneView;

export function buildCelebrationView(c: Celebration, data: AppData, ev: Evaluation, today: DateKey): CelebrationView {
  const streak = ev.streak.current;
  if (c.kind === "day-complete") {
    return { kind: "day-complete", streak, ...DAY_COMPLETE_COPY };
  }

  const content = MILESTONES[c.day];
  const challengeCompleted = c.challengeTier !== null;
  const ch = ev.challenge;
  const hero: MilestoneView["hero"] = challengeCompleted || c.day === 100 ? "trophy" : c.day === 7 ? "sparks" : c.day === 30 ? "confetti" : c.day === 50 ? "gauge" : "flame";

  const stats: MilestoneView["stats"] = [{ id: "streak", label: "Current Streak", value: plural(streak, "Day") }];
  if (c.day >= 100) {
    stats.push({ id: "perfect", label: "Perfect Days", value: String(ev.totals.perfectDays) });
    stats.push({ id: "restores", label: "Restores Used", value: String(effectiveRestores(data.restores, today).valid.length) });
  } else if (ch.activeTier !== null) {
    stats.push({ id: "challenge", label: "Challenge Progress", value: `${ch.progress ?? streak} / ${ch.activeTier} Days` });
  } else {
    stats.push({ id: "perfect", label: "Perfect Days", value: String(ev.totals.perfectDays) });
  }

  let progress: MilestoneView["progress"] = null;
  if (challengeCompleted) progress = { value: c.challengeTier!, max: c.challengeTier! };
  else if (c.day === 50 && ch.activeTier !== null) progress = { value: Math.min(ch.progress ?? streak, ch.activeTier), max: ch.activeTier };

  const next = challengeCompleted ? nextTier(c.challengeTier!) : null;
  // Only prompt for a tier that can really be started now (the engine offers it after completion).
  const nextChallenge = next !== null && ch.offeredTier === next ? { tier: next, label: challengeName(next) } : null;

  return {
    kind: "milestone",
    day: c.day,
    headline: `DAY ${c.day}`,
    subtitle: challengeCompleted ? "Challenge Completed" : content.subtitle,
    title: content.title,
    message: content.message,
    badge: content.badge,
    hero,
    animated: challengeCompleted || ANIMATED_MILESTONES.includes(c.day),
    challengeCompleted,
    stats,
    progress,
    checkpoints: content.checkpoints.map((d, i, all) => ({ day: d, label: `Day ${d}`, current: i === all.length - 1 })),
    nextChallenge,
    shareText: `Day ${c.day} on Iron Mind: ${content.title}. ${plural(streak, "day")} of showing up.`,
  };
}
