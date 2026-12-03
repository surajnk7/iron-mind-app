import type { DateKey } from "@/domain/dates";
import { effectivePauses, effectiveRestores } from "@/domain/quotas";
import { TIERS } from "@/domain/rules";
import type { ChallengeTier, Evaluation } from "@/domain/types";
import { MILESTONES } from "@/features/celebrations/content";
import type { AppData } from "@/storage/schema";

export const TIER_TAGLINES: Readonly<Record<ChallengeTier, string>> = {
  100: "Build habits. Create change.",
  200: "Deeper habits. Stronger you.",
  365: "Make it a lifestyle.",
  1000: "The ultimate transformation.",
};

/** The hero line on the detail screen for the first tier (reference); the rest reuse their list line. */
export const detailTagline = (tier: ChallengeTier) => (tier === 100 ? "Small steps. Big changes." : TIER_TAGLINES[tier]);

export const tierName = (tier: ChallengeTier) => `${tier} Days Challenge`;

export type TierState = "active" | "completed" | "available" | "locked";

export interface TierRow {
  tier: ChallengeTier;
  name: string;
  tagline: string;
  state: TierState;
  completedOn: DateKey | null;
  /** For locked tiers: the tier that has to be completed first. */
  unlocksAfter: ChallengeTier | null;
}

export type WallCellState = "done" | "slot" | "todo";
export interface WallCell {
  n: number;
  state: WallCellState;
  /** Today's cell: done when today already counts, otherwise the next day to earn. */
  today: boolean;
}

export const WALL_BLOCK = 100;

/**
 * The wall of day circles. Progress is the streak (it carries over between tiers, Q2), so the first
 * `progress` circles are filled. Today's circle is marked: it is the last filled one when today
 * already counts, otherwise the next one to earn.
 */
export function wallCells(tier: number, progress: number, todayCounts: boolean): WallCell[] {
  const done = Math.max(0, Math.min(progress, tier));
  const slot = todayCounts ? done : Math.min(done + 1, tier);
  return Array.from({ length: tier }, (_, i) => {
    const n = i + 1;
    return { n, state: n <= done ? "done" : "todo", today: n === slot };
  });
}

/** Wall blocks of 100 days, so a 1000-day wall never puts 1000 circles on screen at once. */
export const wallBlocks = (tier: number) => Math.ceil(tier / WALL_BLOCK);
export const blockOf = (n: number) => Math.max(0, Math.floor((Math.max(1, n) - 1) / WALL_BLOCK));

export interface ActiveChallengeView {
  tier: ChallengeTier;
  name: string;
  /** The line on the list card. */
  tagline: string;
  /** The line under the title on the detail screen. */
  heroTagline: string;
  progress: number;
  percent: number;
  remaining: number;
  streak: number;
  perfectDays: number;
  restoresUsed: number;
  pausesUsed: number;
  cells: WallCell[];
  todaySlot: number;
  currentBlock: number;
  upcoming: { day: number; title: string }[];
}

export interface ChallengeView {
  status: Evaluation["challenge"]["status"];
  rows: TierRow[];
  active: ActiveChallengeView | null;
  /** The tier that can be started right now, if none is active. */
  offered: ChallengeTier | null;
  completed: TierRow[];
  /** Locked tiers, shown visibly under "Next Challenges". */
  upNext: TierRow[];
}

export function buildChallengeView(data: AppData, ev: Evaluation, today: DateKey): ChallengeView {
  const ch = ev.challenge;
  const doneOn = new Map(ch.completed.map((c) => [c.tier, c.completedOn]));

  const rows: TierRow[] = TIERS.map((tier, i) => {
    const state: TierState = doneOn.has(tier) ? "completed" : ch.activeTier === tier ? "active" : ch.offeredTier === tier ? "available" : "locked";
    return { tier, name: tierName(tier), tagline: TIER_TAGLINES[tier], state, completedOn: doneOn.get(tier) ?? null, unlocksAfter: state === "locked" && i > 0 ? TIERS[i - 1] : null };
  });

  let active: ActiveChallengeView | null = null;
  if (ch.activeTier !== null) {
    const tier = ch.activeTier;
    const progress = Math.min(ch.progress ?? ev.streak.current, tier);
    const todayCounts = ev.todayRecord?.status === "success";
    const cells = wallCells(tier, progress, todayCounts);
    const todaySlot = cells.find((c) => c.today)?.n ?? progress;
    active = {
      tier,
      name: tierName(tier),
      tagline: TIER_TAGLINES[tier],
      heroTagline: detailTagline(tier),
      progress,
      percent: ch.percent ?? 0,
      remaining: Math.max(0, tier - progress),
      streak: ev.streak.current,
      perfectDays: ev.totals.perfectDays,
      restoresUsed: effectiveRestores(data.restores, today).valid.length,
      pausesUsed: effectivePauses(data.pauses, today).valid.length,
      cells,
      todaySlot,
      currentBlock: blockOf(todaySlot),
      upcoming: ev.nextMilestones.slice(0, 3).map((day) => ({ day, title: MILESTONES[day]?.title ?? `Day ${day}` })),
    };
  }

  return {
    status: ch.status,
    rows,
    active,
    offered: ch.offeredTier,
    completed: rows.filter((r) => r.state === "completed"),
    /** Locked tiers only: the tier that can start now is offered in the hero card instead. */
    upNext: rows.filter((r) => r.state === "locked"),
  };
}

/** The motivating line under a locked tier: how far away it is, or what comes first. */
export function unlockHint(row: TierRow, active: ActiveChallengeView | null): string | null {
  if (row.state !== "locked" || row.unlocksAfter === null) return null;
  if (active && active.tier === row.unlocksAfter) return `Unlocks in ${active.remaining} ${active.remaining === 1 ? "day" : "days"}`;
  return `Unlocks after the ${row.unlocksAfter} Day Challenge`;
}
