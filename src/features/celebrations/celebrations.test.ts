import { describe, expect, it } from "vitest";
import { evaluate } from "@/domain/evaluate";
import { markChallengeSeen, markMilestoneSeen, startChallenge, toEngineInput } from "@/storage/mutations";
import { emptyAppData, type AppData } from "@/storage/schema";
import { day, must, onboarded, tickDay, withRun } from "@/storage/test-support";
import type { DateKey } from "@/domain/dates";
import { MILESTONES } from "./content";
import { dayCompleteTriggered, pendingMilestones } from "./queue";
import { buildCelebrationView } from "./view-model";

const ev = (data: AppData, today: DateKey) => {
  const input = toEngineInput(data);
  if (!input) throw new Error("not onboarded");
  return evaluate(input, today);
};
const pending = (data: AppData, i: number) => pendingMilestones(data, ev(data, day(i)), day(i));

describe("pendingMilestones", () => {
  it("nothing before the first milestone", () => {
    expect(pending(withRun(onboarded(), 6), 5)).toEqual([]);
  });

  it("Day 7 is celebrated on the day it is earned and not again after it is seen", () => {
    const d = withRun(onboarded(), 7);
    expect(pending(d, 6)).toEqual([{ kind: "milestone", day: 7, challengeTier: null }]);
    expect(pending(markMilestoneSeen(d, 7), 6)).toEqual([]);
  });

  it("is not replayed the next day, nor for old unseen milestones (e.g. after a backup import)", () => {
    const d = withRun(onboarded(), 8);
    expect(pending(d, 7)).toEqual([]);
  });

  it("a seen milestone stays seen if the streak breaks and is rebuilt", () => {
    let d = withRun(onboarded(), 7);
    d = markMilestoneSeen(d, 7);
    // break (skip days 7-9), rebuild a new 7-run
    for (let i = 10; i < 17; i++) d = tickDay(d, i, 2);
    expect(pending(d, 16)).toEqual([]);
  });

  it("Day 100 with the 100 Day Challenge is ONE combined screen (milestone + challenge)", () => {
    let d = withRun(onboarded(), 100);
    d = markMilestoneSeen(markMilestoneSeen(markMilestoneSeen(d, 7), 30), 50);
    expect(pending(d, 99)).toEqual([{ kind: "milestone", day: 100, challengeTier: 100 }]);
  });

  it("Day 100 without a challenge is a plain milestone", () => {
    const base = onboarded();
    const d = withRun({ ...base, challengeStarts: [] }, 100);
    const p = pending(markMilestoneSeen(markMilestoneSeen(markMilestoneSeen(d, 7), 30), 50), 99);
    expect(p).toEqual([{ kind: "milestone", day: 100, challengeTier: null }]);
  });

  it("starting the 100 challenge when the streak is already past 100 celebrates the completion even if the milestone was seen", () => {
    const base = onboarded();
    let d = withRun({ ...base, challengeStarts: [] }, 105);
    d = [7, 30, 50, 100].reduce(markMilestoneSeen, d);
    d = must(startChallenge(d, 100, day(104))).data;
    expect(pending(d, 104)).toEqual([{ kind: "milestone", day: 100, challengeTier: 100 }]);
    expect(pending(markChallengeSeen(d, 100), 104)).toEqual([]);
  });
});

describe("dayCompleteTriggered", () => {
  const snap = (date: DateKey, perfect: boolean) => ({ date, perfect });
  it("fires on the flip to perfect, once per day", () => {
    const none = new Set<DateKey>();
    expect(dayCompleteTriggered(snap(day(0), false), snap(day(0), true), none)).toBe(true);
    expect(dayCompleteTriggered(snap(day(0), false), snap(day(0), true), new Set([day(0)]))).toBe(false);
  });
  it("stays silent when opening the app on an already perfect day, on a new day, or when un-ticking", () => {
    const none = new Set<DateKey>();
    expect(dayCompleteTriggered(null, snap(day(0), true), none)).toBe(false);
    expect(dayCompleteTriggered(snap(day(0), true), snap(day(1), true), none)).toBe(false);
    expect(dayCompleteTriggered(snap(day(0), true), snap(day(0), false), none)).toBe(false);
    expect(dayCompleteTriggered(snap(day(0), false), snap(day(1), true), none)).toBe(false);
  });
});

describe("buildCelebrationView", () => {
  it("Day 7: spec title/message, two stats with challenge progress, 4 checkpoints, animated, no prompt", () => {
    const d = withRun(onboarded(), 7);
    const v = buildCelebrationView({ kind: "milestone", day: 7, challengeTier: null }, d, ev(d, day(6)), day(6));
    if (v.kind !== "milestone") throw new Error();
    expect(v).toMatchObject({ headline: "DAY 7", subtitle: "One Week Complete", title: "Week Warrior", message: "Seven days of consistency. Keep building.", hero: "sparks", animated: true, nextChallenge: null });
    expect(v.stats).toEqual([
      { id: "streak", label: "Current Streak", value: "7 Days" },
      { id: "challenge", label: "Challenge Progress", value: "7 / 100 Days" },
    ]);
    expect(v.checkpoints.map((c) => c.day)).toEqual([1, 3, 5, 7]);
    expect(v.checkpoints.at(-1)?.current).toBe(true);
  });

  it("Day 50 shows the 50 / 100 gauge", () => {
    const d = withRun(onboarded(), 50);
    const v = buildCelebrationView({ kind: "milestone", day: 50, challengeTier: null }, d, ev(d, day(49)), day(49));
    expect(v.kind === "milestone" && v.hero === "gauge" && v.progress).toEqual({ value: 50, max: 100 });
  });

  it("challenge completion: trophy, 3 stats, full bar, and the 200 Day prompt", () => {
    const d = withRun(onboarded(), 100);
    const v = buildCelebrationView({ kind: "milestone", day: 100, challengeTier: 100 }, d, ev(d, day(99)), day(99));
    if (v.kind !== "milestone") throw new Error();
    expect(v).toMatchObject({ headline: "DAY 100", subtitle: "Challenge Completed", title: "Century Champion", hero: "trophy", animated: true, progress: { value: 100, max: 100 }, nextChallenge: { tier: 200, label: "200 Day Challenge" } });
    expect(v.stats.map((s) => s.id)).toEqual(["streak", "perfect", "restores"]);
    expect(v.stats[0].value).toBe("100 Days");
    expect(v.checkpoints.map((c) => c.day)).toEqual([1, 25, 50, 75, 100]);
  });

  it("the last tier has no next prompt, and Days 200/365/1000 without a challenge are not animated", () => {
    const d = withRun(onboarded(), 3);
    const e = ev(d, day(2));
    const last = buildCelebrationView({ kind: "milestone", day: 1000, challengeTier: 1000 }, d, e, day(2));
    expect(last.kind === "milestone" && last.nextChallenge).toBeNull();
    for (const m of [200, 365, 1000]) {
      const v = buildCelebrationView({ kind: "milestone", day: m, challengeTier: null }, d, e, day(2));
      expect(v.kind === "milestone" && v.animated).toBe(false);
    }
  });

  it("Day Complete carries the current streak", () => {
    const d = withRun(onboarded(), 3, 4);
    const v = buildCelebrationView({ kind: "day-complete", date: day(2) }, d, ev(d, day(2)), day(2));
    expect(v).toMatchObject({ kind: "day-complete", streak: 3, title: "Day Complete!" });
  });
});

describe("milestone content", () => {
  it("covers every engine milestone with the spec's titles", () => {
    expect(Object.keys(MILESTONES).map(Number)).toEqual([7, 30, 50, 100, 200, 365, 1000]);
    expect(Object.values(MILESTONES).map((m) => m.title)).toEqual(["Week Warrior", "Momentum Builder", "Momentum Master", "Century Champion", "Consistency Architect", "One Year Strong", "Iron Mind"]);
  });
  it("emptyAppData has nothing seen", () => {
    expect(emptyAppData().celebrations).toEqual({ milestonesSeen: [], challengesSeen: [] });
  });
});
