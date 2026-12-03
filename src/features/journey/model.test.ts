import { describe, expect, it } from "vitest";
import { evaluate } from "@/domain/evaluate";
import { restoreStreak, schedulePause, toEngineInput } from "@/storage/mutations";
import type { AppData } from "@/storage/schema";
import { D0, day, must, onboarded, tickDay, withRun } from "@/storage/test-support";
import { addMonths, buildJourneyView, clampMonth, dayDetail, dayLabel, monthGrid, monthLabel, monthOf, monthRange, monthShort } from "./model";

const evalAt = (d: AppData, i: number) => {
  const input = toEngineInput(d);
  if (!input) throw new Error("not onboarded");
  return evaluate(input, day(i));
};

describe("months", () => {
  it("adds and subtracts across year ends", () => {
    expect(addMonths("2026-11", 2)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-03", 0)).toBe("2026-03");
    expect(addMonths("2026-01", -13)).toBe("2024-12");
  });
  it("labels", () => {
    expect(monthLabel("2026-09")).toBe("September 2026");
    expect(monthShort("2026-09")).toBe("Sep 2026");
    expect(dayLabel("2026-09-18")).toBe("September 18");
    expect(monthOf("2026-09-18")).toBe("2026-09");
  });
  it("range runs from the start month to this month, and clamps", () => {
    const ev = evalAt(onboarded(), 70); // D0 = 2026-01-01, day 70 = 2026-03-12
    const r = monthRange(ev, day(70));
    expect(r).toEqual({ min: "2026-01", max: "2026-03" });
    expect(clampMonth("2025-12", r)).toBe("2026-01");
    expect(clampMonth("2026-07", r)).toBe("2026-03");
    expect(clampMonth("2026-02", r)).toBe("2026-02");
  });
});

describe("monthGrid", () => {
  it("is Sunday-first, padded with null, always whole weeks", () => {
    const d = withRun(onboarded(), 40, 3);
    const weeks = monthGrid("2026-01", evalAt(d, 39), day(39));
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    // 1 Jan 2026 is a Thursday: Sun-Wed are padding
    expect(weeks[0].slice(0, 4)).toEqual([null, null, null, null]);
    expect(weeks[0][4]?.date).toBe("2026-01-01");
    const days = weeks.flat().filter(Boolean);
    expect(days).toHaveLength(31);
  });

  it("carries the engine's heat level, marks today and only enables days that have records", () => {
    let d = onboarded();
    d = tickDay(d, 0, 1);
    d = tickDay(d, 1, 2);
    d = tickDay(d, 2, 3);
    d = tickDay(d, 3, 4);
    const weeks = monthGrid("2026-01", evalAt(d, 3), day(3));
    const cells = weeks.flat().filter((c): c is NonNullable<typeof c> => c !== null);
    expect(cells.slice(0, 4).map((c) => c.level)).toEqual([1, 2, 3, 4]);
    expect(cells[3]).toMatchObject({ isToday: true, perfect: true, selectable: true, completed: 4, total: 4 });
    expect(cells[4]).toMatchObject({ selectable: false, status: "none", level: 0 });
    expect(cells[3].label).toBe("Sunday January 4, 4 of 4 habits, done");
  });

  it("days before the start date are visible but not selectable", () => {
    const d = onboarded(day(10));
    const weeks = monthGrid("2026-01", evalAt(d, 12), day(12));
    const cells = weeks.flat().filter((c): c is NonNullable<typeof c> => c !== null);
    expect(cells.filter((c) => c.selectable).map((c) => c.day)).toEqual([11, 12, 13]);
    expect(cells[0].label).toContain("no data");
  });

  it("every month of a year has 28-31 real days and 4-6 weeks", () => {
    const d = withRun(onboarded(), 400, 2);
    const ev = evalAt(d, 399);
    for (let m = 0; m < 12; m++) {
      const month = addMonths("2026-01", m);
      const weeks = monthGrid(month, ev, day(399));
      const n = weeks.flat().filter(Boolean).length;
      expect([28, 29, 30, 31]).toContain(n);
      expect(weeks.length).toBeGreaterThanOrEqual(4);
      expect(weeks.length).toBeLessThanOrEqual(6);
    }
  });
});

describe("dayDetail", () => {
  it("lists completed and missed habits for a past day", () => {
    let d = onboarded();
    d = tickDay(d, 0, 3);
    d = tickDay(d, 1, 2);
    const det = dayDetail(d, evalAt(d, 1), day(0), day(1));
    expect(det).toMatchObject({ title: "January 1", weekday: "Thursday", state: "success", completed: 3, total: 4 });
    expect(det.habits.map((h) => [h.name, h.mark])).toEqual([
      ["Cybersecurity", "done"],
      ["DSA", "done"],
      ["Workout", "done"],
      ["Tech News", "missed"],
    ]);
  });

  it("today's unticked habits are 'pending', not 'missed'", () => {
    const d = tickDay(onboarded(), 0, 1);
    const det = dayDetail(d, evalAt(d, 0), day(0), day(0));
    expect(det.state).toBe("open");
    expect(det.habits.map((h) => h.mark)).toEqual(["done", "pending", "pending", "pending"]);
  });

  it("a paused day shows the pause and no done/missed marks", () => {
    let d = withRun(onboarded(), 3, 2);
    d = must(schedulePause(d, "Travel", day(2))).data; // pauses day 3
    const det = dayDetail(d, evalAt(d, 4), day(3), day(4));
    expect(det.state).toBe("paused");
    expect(det.pause).toEqual({ reason: "Travel", createdOn: day(2) });
    expect(det.habits.every((h) => h.mark === "paused")).toBe(true);
  });

  it("a restored day shows the restore and its pending weekend compensation; the day it was used shows that", () => {
    let d = withRun(onboarded(), 3, 2); // days 0-2, day 3 missed
    d = must(restoreStreak(d, "Exam", day(4))).data; // used on day 4 for day 3
    d = tickDay(d, 4, 2);
    const ev = evalAt(d, 4);
    const missed = dayDetail(d, ev, day(3), day(4));
    expect(missed.state).toBe("restored");
    expect(missed.restored).toMatchObject({ usedOn: day(4), reason: "Exam" });
    expect(missed.restored?.compensation.completedOn).toBeNull();
    const here = dayDetail(d, ev, day(4), day(4));
    expect(here.restoreUsedHere).toEqual({ missedDate: day(3), reason: "Exam" });
    expect(here.restored).toBeNull();
  });

  it("a date without a record is 'none' with no habits", () => {
    const d = onboarded(day(5));
    const det = dayDetail(d, evalAt(d, 6), day(2), day(6));
    expect(det).toMatchObject({ state: "none", habits: [], completed: 0, total: 0 });
  });

  it("counts match the engine for every day of a mixed history", () => {
    let d = onboarded();
    for (let i = 0; i < 30; i++) d = tickDay(d, i, i % 5);
    const ev = evalAt(d, 29);
    for (const rec of ev.days) {
      const det = dayDetail(d, ev, rec.date, day(29));
      if (rec.status === "paused") continue;
      expect(det.habits.filter((h) => h.mark === "done").length).toBe(rec.completed);
      expect(det.habits.length).toBe(rec.total);
    }
  });
});

describe("buildJourneyView", () => {
  it("stats, all seven milestones with their earned dates, and the challenge", () => {
    const d = withRun(onboarded(), 31, 2);
    const v = buildJourneyView(evalAt(d, 30));
    expect(v).toMatchObject({ streak: 31, best: 31, completedDays: 31, perfectDays: 0, earnedCount: 2 });
    expect(v.milestones.map((m) => m.day)).toEqual([7, 30, 50, 100, 200, 365, 1000]);
    expect(v.milestones.map((m) => m.title)).toEqual(["Week Warrior", "Momentum Builder", "Momentum Master", "Century Champion", "Consistency Architect", "One Year Strong", "Iron Mind"]);
    expect(v.milestones[0].earnedOn).toBe(day(6));
    expect(v.milestones[1].earnedOn).toBe(day(29));
    expect(v.milestones[2].earnedOn).toBeNull();
    expect(v.challenge).toEqual({ kind: "active", tier: 100, name: "100 Day Challenge", progress: 31, percent: 31 });
  });

  it("best streak survives a break; no challenge reads as an offer", () => {
    let d = withRun({ ...onboarded(), challengeStarts: [] }, 10, 2);
    d = tickDay(d, 14, 2);
    const v = buildJourneyView(evalAt(d, 14));
    expect(v).toMatchObject({ streak: 1, best: 10 });
    expect(v.challenge).toEqual({ kind: "none", label: "Start the 100 Day Challenge" });
  });

  it("D0 is the epoch these tests assume", () => {
    expect(D0).toBe("2026-01-01");
  });
});

