import { describe, expect, it } from "vitest";
import { evaluate } from "@/domain/evaluate";
import { addHabit, completeWeekendCompensation, removeHabit, restoreStreak, schedulePause, startChallenge, toEngineInput } from "@/storage/mutations";
import { day, must, onboarded, tickDay, withRun } from "@/storage/test-support";
import type { AppData } from "@/storage/schema";
import type { DateKey } from "@/domain/dates";
import { QUOTES, quoteFor } from "./content";
import { buildHomeView, weekOf } from "./view-model";

const view = (data: AppData, today: DateKey) => {
  const input = toEngineInput(data);
  if (!input) throw new Error("not onboarded");
  return buildHomeView(data, evaluate(input, today), today);
};

describe("weekOf", () => {
  it("is Monday-first and marks today", () => {
    const w = weekOf("2026-10-11"); // Sunday
    expect(w.map((d) => d.weekday)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(w[0].date).toBe("2026-10-05");
    expect(w.filter((d) => d.isToday).map((d) => d.date)).toEqual(["2026-10-11"]);
    expect(w[6].label).toBe("Sunday 11");
  });
  it("starts on the same day when today is Monday and crosses month ends", () => {
    expect(weekOf("2026-03-02")[0].date).toBe("2026-03-02");
    const w = weekOf("2026-03-03");
    expect(w.map((d) => d.day)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(weekOf("2026-04-01")[0].date).toBe("2026-03-30");
  });
});

describe("quoteFor", () => {
  it("is stable within a day, rotates daily, and never fails for dates before the epoch", () => {
    expect(quoteFor("2026-05-05")).toBe(quoteFor("2026-05-05"));
    expect(quoteFor("2026-01-01")).not.toBe(quoteFor("2026-01-02"));
    expect(QUOTES).toContain(quoteFor("2020-02-29"));
  });
});

describe("buildHomeView", () => {
  it("day one: nothing ticked, needs 2 of 4, challenge 0/100", () => {
    const v = view(onboarded(), day(0));
    expect(v).toMatchObject({ name: "Asha", streak: 0, completed: 0, total: 4, required: 2, remaining: 2, dayState: "open", canTick: true, banner: null });
    expect(v.gauge).toMatchObject({ value: 0, max: 100, percent: 0, challengeActive: true });
    expect(v.habits.map((h) => h.name)).toEqual(["Cybersecurity", "DSA", "Workout", "Tech News"]);
  });

  it("meeting the threshold marks the day met and counts toward the gauge", () => {
    const v = view(tickDay(onboarded(), 0, 2), day(0));
    expect(v).toMatchObject({ completed: 2, remaining: 0, dayState: "met", streak: 1 });
    expect(v.gauge.value).toBe(1);
  });

  it("a running streak shows value/max of the active challenge", () => {
    const v = view(withRun(onboarded(), 13, 2), day(13));
    expect(v.streak).toBe(13);
    expect(v.gauge).toMatchObject({ value: 13, max: 100, percent: 13 });
    expect(v.banner).toBeNull();
  });

  it("without a started challenge the gauge previews the streak toward the offered tier", () => {
    const data = onboarded();
    const noChallenge: AppData = { ...data, challengeStarts: [] };
    const v = view(withRun(noChallenge, 5, 2), day(5));
    expect(v.gauge).toMatchObject({ challengeActive: false, max: 100, value: 5 });
  });

  it("yesterday missed with a free restore: at-risk banner, streak held", () => {
    const v = view(withRun(onboarded(), 12, 2), day(13)); // day 12 skipped
    expect(v.streak).toBe(12);
    expect(v.banner).toMatchObject({ kind: "at-risk", streakAtStake: 12 });
  });

  it("a pause today: paused state, nothing to tick, neutral banner", () => {
    let d = withRun(onboarded(), 5, 2);
    d = must(schedulePause(d, "Travel", day(4))).data;
    const v = view(d, day(5));
    expect(v).toMatchObject({ dayState: "paused", canTick: false });
    expect(v.banner).toEqual({ kind: "paused" });
    expect(v.streak).toBe(5);
  });

  it("a pause tomorrow shows the heads-up", () => {
    let d = withRun(onboarded(), 5, 2);
    d = must(schedulePause(d, "Travel", day(5))).data;
    expect(view(d, day(5)).banner).toEqual({ kind: "pause-tomorrow" });
  });

  describe("weekend session after a restore", () => {
    // 2026-01-01 is a Thursday: day(2) Sat missed, restored Sun day(3); next weekend is day(9) Sat, day(10) Sun
    const restored = () => {
      let d = must(restoreStreak(withRun(onboarded(), 2, 2), "Illness", day(3))).data;
      for (let i = 3; i <= 10; i++) d = tickDay(d, i, 2);
      return d;
    };
    it("is offered on a later Saturday and Sunday, never midweek or on the restore day", () => {
      const d = restored();
      expect(view(d, day(3)).banner).toBeNull();
      expect(view(d, day(8)).banner).toBeNull();
      expect(view(d, day(9)).banner).toEqual({ kind: "weekend-session", missedDate: day(2) });
      expect(view(d, day(10)).banner).toEqual({ kind: "weekend-session", missedDate: day(2) });
    });
    it("goes away once done, and yields to more urgent banners", () => {
      const done = must(completeWeekendCompensation(restored(), day(2), day(9))).data;
      expect(view(done, day(10)).banner).toBeNull();
      const paused = must(schedulePause(restored(), "Travel", day(9))).data;
      expect(view(paused, day(9)).banner).toEqual({ kind: "pause-tomorrow" });
    });
  });

  it("habit changes take effect tomorrow: a removed habit stays today, flagged as ending", () => {
    let d = onboarded();
    d = must(removeHabit(d, "workout", day(3))).data;
    const today = view(d, day(3));
    expect(today.total).toBe(4);
    expect(today.habits.find((h) => h.id === "workout")?.endsTomorrow).toBe(true);
    const next = view(d, day(4));
    expect(next.total).toBe(3);
    expect(next.habits.some((h) => h.id === "workout")).toBe(false);
  });

  it("a habit added today is not listed until tomorrow", () => {
    let d = onboarded();
    d = must(addHabit(d, { name: "Reading", icon: "book-open" }, day(2))).data;
    expect(view(d, day(2)).total).toBe(4);
    expect(view(d, day(3)).total).toBe(5);
  });

  it("a challenge started later is reflected in the gauge", () => {
    const base = onboarded();
    const d = must(startChallenge({ ...base, challengeStarts: [] }, 100, day(0))).data;
    expect(view(d, day(0)).gauge.challengeActive).toBe(true);
  });
});
