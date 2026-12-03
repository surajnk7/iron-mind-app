import { describe, expect, it } from "vitest";
import { evaluate } from "@/domain/evaluate";
import { schedulePause, startChallenge, toEngineInput } from "@/storage/mutations";
import type { AppData } from "@/storage/schema";
import { day, must, onboarded, tickDay, withRun } from "@/storage/test-support";
import type { DateKey } from "@/domain/dates";
import { blockOf, buildChallengeView, unlockHint, wallBlocks, wallCells } from "./view-model";

const view = (d: AppData, i: number) => {
  const input = toEngineInput(d);
  if (!input) throw new Error("not onboarded");
  const today: DateKey = day(i);
  return buildChallengeView(d, evaluate(input, today), today);
};

describe("wallCells", () => {
  it("fills the first N circles and marks today's", () => {
    const cells = wallCells(100, 24, true);
    expect(cells).toHaveLength(100);
    expect(cells.filter((c) => c.state === "done")).toHaveLength(24);
    expect(cells.filter((c) => c.today).map((c) => c.n)).toEqual([24]);
  });
  it("when today does not count yet, today's circle is the next one to earn", () => {
    const cells = wallCells(100, 24, false);
    expect(cells.find((c) => c.today)).toMatchObject({ n: 25, state: "todo" });
  });
  it("edges: nothing done, everything done, bad progress", () => {
    expect(wallCells(100, 0, false).find((c) => c.today)?.n).toBe(1);
    expect(wallCells(100, 100, true).every((c) => c.state === "done")).toBe(true);
    expect(wallCells(100, 150, false).filter((c) => c.state === "done")).toHaveLength(100);
    expect(wallCells(100, -3, true).filter((c) => c.state === "done")).toHaveLength(0);
  });
  it("blocks of 100 keep every wall small", () => {
    expect([100, 200, 365, 1000].map(wallBlocks)).toEqual([1, 2, 4, 10]);
    expect([1, 100, 101, 365, 1000].map(blockOf)).toEqual([0, 0, 1, 3, 9]);
  });
});

describe("buildChallengeView", () => {
  it("active 100 Day Challenge: progress, stats, wall and upcoming milestones", () => {
    const d = withRun(onboarded(), 24, 2);
    const v = view(d, 23);
    expect(v.status).toBe("active");
    expect(v.offered).toBeNull();
    expect(v.active).toMatchObject({ tier: 100, name: "100 Days Challenge", tagline: "Build habits. Create change.", heroTagline: "Small steps. Big changes.", progress: 24, percent: 24, remaining: 76, streak: 24, restoresUsed: 0, pausesUsed: 0, todaySlot: 24, currentBlock: 0 });
    expect(v.active?.upcoming).toEqual([
      { day: 30, title: "Momentum Builder" },
      { day: 50, title: "Momentum Master" },
      { day: 100, title: "Century Champion" },
    ]);
    expect(v.rows.map((r) => r.state)).toEqual(["active", "locked", "locked", "locked"]);
    expect(v.rows[1].unlocksAfter).toBe(100);
    expect(v.upNext.map((r) => r.tier)).toEqual([200, 365, 1000]);
  });

  it("no challenge started: nothing active, 100 is available, the rest locked", () => {
    const base = onboarded();
    const v = view({ ...base, challengeStarts: [] }, 0);
    expect(v.status).toBe("not-started");
    expect(v.active).toBeNull();
    expect(v.offered).toBe(100);
    expect(v.rows.map((r) => r.state)).toEqual(["available", "locked", "locked", "locked"]);
    expect(v.upNext.map((r) => r.tier)).toEqual([200, 365, 1000]);
  });

  it("after 100: completed list, 200 is available; starting it keeps the streak (101 / 200 next day)", () => {
    let d = withRun(onboarded(), 100, 2);
    let v = view(d, 99);
    expect(v.status).toBe("awaiting-start");
    expect(v.completed).toEqual([expect.objectContaining({ tier: 100, completedOn: day(99) })]);
    expect(v.rows.map((r) => r.state)).toEqual(["completed", "available", "locked", "locked"]);
    d = must(startChallenge(d, 200, day(99))).data;
    d = tickDay(d, 100, 2);
    v = view(d, 100);
    expect(v.active).toMatchObject({ tier: 200, progress: 101, percent: 50, todaySlot: 101, currentBlock: 1 });
    expect(v.active?.cells.filter((c) => c.state === "done")).toHaveLength(101);
  });

  it("a broken streak resets the wall to zero but the challenge stays active", () => {
    let d = withRun(onboarded(), 10, 2);
    d = tickDay(d, 14, 2); // days 10-13 missed
    const v = view(d, 14);
    expect(v.active).toMatchObject({ tier: 100, progress: 1, streak: 1 });
  });

  it("counts restores and pauses used (lifetime)", () => {
    let d = withRun(onboarded(), 5, 2);
    d = must(schedulePause(d, "Travel", day(4))).data;
    const v = view(d, 5);
    expect(v.active?.pausesUsed).toBe(1);
  });
});

describe("unlockHint", () => {
  it("counts down for the next tier, otherwise names what unlocks it", () => {
    const v = view(withRun(onboarded(), 24, 2), 23);
    expect(unlockHint(v.rows[1], v.active)).toBe("Unlocks in 76 days");
    expect(unlockHint(v.rows[2], v.active)).toBe("Unlocks after the 200 Day Challenge");
  });
  it("says 1 day, and has nothing to say for tiers that are not locked", () => {
    const v = view(withRun(onboarded(), 99, 2), 98);
    expect(unlockHint(v.rows[1], v.active)).toBe("Unlocks in 1 day");
    expect(unlockHint(v.rows[0], v.active)).toBeNull();
  });
});
