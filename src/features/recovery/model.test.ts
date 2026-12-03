import { describe, expect, it } from "vitest";
import { evaluate } from "@/domain/evaluate";
import { completeWeekendCompensation, restoreStreak, schedulePause, toEngineInput } from "@/storage/mutations";
import type { AppData } from "@/storage/schema";
import { day, must, onboarded, tickDay, withRun } from "@/storage/test-support";
import { buildRecoveryView, formatRemaining, msUntilLocalMidnight, nextMonthStart, sessionText, shortDay } from "./model";

const view = (d: AppData, i: number) => {
  const input = toEngineInput(d);
  if (!input) throw new Error("not onboarded");
  return buildRecoveryView(d, evaluate(input, day(i)), day(i));
};

describe("clock helpers", () => {
  it("time until local midnight", () => {
    expect(msUntilLocalMidnight(new Date(2026, 9, 11, 23, 15, 0))).toBe(45 * 60_000);
    expect(msUntilLocalMidnight(new Date(2026, 9, 11, 0, 0, 0))).toBe(24 * 3_600_000);
    expect(msUntilLocalMidnight(new Date(2026, 11, 31, 23, 59, 30))).toBe(30_000);
  });
  it("formats remaining time, rounding up so it never reads 0m early", () => {
    expect(formatRemaining(23 * 3_600_000 + 45 * 60_000)).toBe("23h 45m");
    expect(formatRemaining(3_600_000)).toBe("1h 00m");
    expect(formatRemaining(30_000)).toBe("1m");
    expect(formatRemaining(45 * 60_000)).toBe("45m");
    expect(formatRemaining(0)).toBe("0m");
    expect(formatRemaining(-5)).toBe("0m");
  });
  it("labels", () => {
    expect(shortDay("2026-10-17")).toBe("Sat 17 Oct");
    expect(nextMonthStart("2026-10-31")).toBe("2026-11-01");
    expect(nextMonthStart("2026-12-15")).toBe("2027-01-01");
  });
});

describe("restore state", () => {
  it("nothing to restore on a healthy day", () => {
    const v = view(withRun(onboarded(), 5, 2), 5);
    expect(v.restore.state).toEqual({ kind: "nothing" });
    expect(v.restore.quota).toMatchObject({ used: 0, limit: 1, available: 1 });
  });
  it("available after missing yesterday", () => {
    const v = view(withRun(onboarded(), 5, 2), 6); // day 5 missed, today = day 6
    expect(v.restore.state).toEqual({ kind: "available", missedDate: day(5), streakAtStake: 5 });
  });
  it("used once this month: shows when it resets; a new miss then has no restore", () => {
    let d = withRun(onboarded(), 5, 2);
    d = must(restoreStreak(d, "Exam", day(6))).data; // day 5 restored (Jan)
    d = tickDay(d, 6, 2);
    let v = view(d, 6);
    expect(v.restore.state).toEqual({ kind: "used", resetsOn: "2026-02-01", usedOn: day(6) });
    expect(v.restore.quota.available).toBe(0);
    d = tickDay(d, 7, 2); // day 8 missed, today day 9
    v = view(d, 9);
    expect(v.restore.state.kind).toBe("used");
  });
  it("the quota is fresh next month", () => {
    let d = withRun(onboarded(), 5, 2);
    d = must(restoreStreak(d, "Exam", day(6))).data;
    expect(view(d, 40).restore.quota.available).toBe(1); // Feb 10
  });
});

describe("pause state", () => {
  it("available, then scheduled for tomorrow, then used for the month", () => {
    let d = withRun(onboarded(), 5, 2);
    expect(view(d, 5).pause.state).toEqual({ kind: "available", date: day(6) });
    d = must(schedulePause(d, "Travel", day(5))).data;
    expect(view(d, 5).pause.state).toEqual({ kind: "scheduled", date: day(6) });
    expect(view(d, 5).pause.quota.available).toBe(0);
    d = tickDay(d, 7, 2);
    expect(view(d, 7).pause.state).toEqual({ kind: "used", resetsOn: "2026-02-01" });
  });
});

describe("weekend sessions", () => {
  // 2026-01-01 is Thursday: day(2) = Sat Jan 3, day(3) = Sun Jan 4
  const restored = () => {
    let d = withRun(onboarded(), 2, 2); // days 0,1 done; day 2 (Sat) missed
    d = must(restoreStreak(d, "Illness", day(3))).data; // used Sun Jan 4 for Sat Jan 3
    return tickDay(d, 3, 2);
  };

  it("pending, not completable on the day of the restore (must be a LATER weekend day)", () => {
    const v = view(restored(), 3);
    expect(v.sessions).toHaveLength(1);
    expect(v.sessions[0]).toMatchObject({ missedDate: day(2), status: "upcoming", dueDate: day(9), canCompleteToday: false, completedOn: null });
    expect(v.pendingSessions).toBe(1);
  });

  it("completable on the next Saturday and Sunday, not in between; stays pending after the weekend with no penalty", () => {
    const d = restored();
    expect(view(d, 5).sessions[0].canCompleteToday).toBe(false); // Tue
    const sat = view(d, 9);
    expect(sat.sessions[0]).toMatchObject({ status: "due", canCompleteToday: true });
    expect(view(d, 10).sessions[0]).toMatchObject({ status: "due", canCompleteToday: true });
    const later = view(d, 20); // a Monday, long after the window
    expect(later.sessions[0]).toMatchObject({ status: "overdue", canCompleteToday: false });
    expect(sessionText(later.sessions[0])).toContain("no penalty");
    expect(view(d, 23).sessions[0].canCompleteToday).toBe(true); // an old, overdue one is still completable on a later Saturday
  });

  it("completing it clears the pending count and is remembered", () => {
    let d = restored();
    d = must(completeWeekendCompensation(d, day(2), day(9))).data;
    const v = view(d, 9);
    expect(v.pendingSessions).toBe(0);
    expect(v.sessions[0]).toMatchObject({ status: "done", completedOn: day(9) });
    expect(sessionText(v.sessions[0])).toBe("Done on Sat 10 Jan");
    expect(view(d, 40).sessions).toEqual([]); // finished ones drop off after the month
  });

  it("session text for upcoming and due", () => {
    const v = view(restored(), 3);
    expect(sessionText(v.sessions[0])).toBe("Due Sat 10 Jan or Sun 11 Jan");
  });
});
