import { describe, expect, it } from "vitest";
import { dayOfWeek } from "./dates";
import { evaluate } from "./evaluate";
import { activeOn, addHabit, cancelRemoval, habitRuleReport, pendingChanges, removeHabit } from "./habits";
import { MIN_HABITS } from "./rules";
import { compensations, completeCompensation } from "./actions";
import { d, habits, makeLog, pause, restore, run, START } from "./test-support";
import type { Habit } from "./types";

const base = (n = 4) => habits(n);
const today = d(10);
const tomorrow = d(11);

describe("habit changes take effect tomorrow (confirmed rule 5)", () => {
  it("an added habit starts tomorrow and never changes today's list", () => {
    const r = addHabit(base(), { id: "reading", createdOn: today }, today);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.habits.find((h) => h.id === "reading")?.createdOn).toBe(tomorrow);
    expect(activeOn(r.habits, today).map((h) => h.id)).toEqual(["cyber", "dsa", "workout", "news"]);
    expect(activeOn(r.habits, tomorrow)).toHaveLength(5);
  });

  it("ignores the createdOn / archivedOn the caller passes", () => {
    const r = addHabit(base(), { id: "x", createdOn: d(0), archivedOn: d(3) }, today);
    if (!r.ok) throw new Error("expected ok");
    expect(r.habits.find((h) => h.id === "x")).toEqual({ id: "x", createdOn: tomorrow });
  });

  it("refuses a duplicate id (even an archived one)", () => {
    const hs: Habit[] = [...base(), { id: "old", createdOn: START, archivedOn: d(5) }];
    expect(addHabit(hs, { id: "old", createdOn: today }, today)).toEqual({ ok: false, code: "duplicate-id" });
  });

  it("a removed habit stops tomorrow, and keeps counting in history", () => {
    const r = removeHabit(base(), "news", today);
    if (!r.ok) throw new Error("expected ok");
    expect(r.habits.find((h) => h.id === "news")?.archivedOn).toBe(tomorrow);
    expect(activeOn(r.habits, today)).toHaveLength(4);
    expect(activeOn(r.habits, tomorrow)).toHaveLength(3);
    expect(activeOn(r.habits, d(3))).toHaveLength(4); // history untouched
  });

  it("removal refused when fewer than 2 would remain tomorrow (confirmed rule 4)", () => {
    expect(removeHabit(base(2), "cyber", today)).toEqual({ ok: false, code: "min-habits" });
    const three = removeHabit(base(3), "cyber", today);
    expect(three.ok).toBe(true);
    if (!three.ok) return;
    expect(removeHabit(three.habits, "dsa", today)).toEqual({ ok: false, code: "min-habits" });
  });

  it("the minimum counts habits that START tomorrow: add one, then you may remove one", () => {
    const added = addHabit(base(2), { id: "reading", createdOn: today }, today);
    if (!added.ok) throw new Error("expected ok");
    const removed = removeHabit(added.habits, "cyber", today);
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(activeOn(removed.habits, tomorrow).map((h) => h.id)).toEqual(["dsa", "reading"]);
    expect(activeOn(removed.habits, today)).toHaveLength(2); // today unchanged
  });

  it("removing a habit that has not started yet just drops it (it never counted)", () => {
    const added = addHabit(base(), { id: "reading", createdOn: today }, today);
    if (!added.ok) throw new Error("expected ok");
    const r = removeHabit(added.habits, "reading", today);
    expect(r).toEqual({ ok: true, habits: base() });
  });

  it("not-found / already removed / removal pending", () => {
    expect(removeHabit(base(), "nope", today)).toEqual({ ok: false, code: "not-found" });
    const once = removeHabit(base(), "news", today);
    if (!once.ok) throw new Error("expected ok");
    expect(removeHabit(once.habits, "news", today)).toEqual({ ok: false, code: "removal-pending" });
    expect(removeHabit(once.habits, "news", d(20))).toEqual({ ok: false, code: "already-removed" });
  });

  it("a removal can be undone the same day, but not later", () => {
    const once = removeHabit(base(), "news", today);
    if (!once.ok) throw new Error("expected ok");
    expect(cancelRemoval(once.habits, "news", today)).toEqual({ ok: true, habits: base() });
    expect(cancelRemoval(once.habits, "news", tomorrow)).toEqual({ ok: false, code: "nothing-pending" });
    expect(cancelRemoval(base(), "news", today)).toEqual({ ok: false, code: "nothing-pending" });
  });

  it("pendingChanges lists what starts / ends tomorrow", () => {
    let hs: Habit[] = base();
    const a = addHabit(hs, { id: "reading", createdOn: today }, today);
    if (!a.ok) throw new Error();
    const r = removeHabit(a.habits, "news", today);
    if (!r.ok) throw new Error();
    hs = r.habits;
    const p = pendingChanges(hs, today);
    expect(p.starting.map((h) => h.id)).toEqual(["reading"]);
    expect(p.ending.map((h) => h.id)).toEqual(["news"]);
  });

  it("does not mutate the input list", () => {
    const hs = Object.freeze(base().map((h) => Object.freeze(h)));
    expect(() => removeHabit(hs, "news", today)).not.toThrow();
    expect(() => addHabit(hs, { id: "z", createdOn: today }, today)).not.toThrow();
  });
});

describe("today's progress is frozen once the day has started", () => {
  it("adding a 5th habit today leaves today's requirement and success unchanged", () => {
    const log = makeLog({ habitCount: 4, counts: [...run(10), 2] });
    const before = evaluate(log, today);
    const added = addHabit(log.habits, { id: "reading", createdOn: today }, today);
    if (!added.ok) throw new Error();
    const after = evaluate({ ...log, habits: added.habits }, today);
    expect(after.todayRecord).toEqual(before.todayRecord);
    expect(after.streak).toEqual(before.streak);
    // tomorrow the bar rises to 3 of 5
    const next = evaluate({ ...log, habits: added.habits }, tomorrow);
    expect(next.todayRecord).toMatchObject({ total: 5, required: 3 });
  });

  it("removing a habit today leaves today's success unchanged", () => {
    const log = makeLog({ habitCount: 4, counts: [...run(10), 2] });
    const r = removeHabit(log.habits, "news", today);
    if (!r.ok) throw new Error();
    const after = evaluate({ ...log, habits: r.habits }, today);
    expect(after.todayRecord).toEqual(evaluate(log, today).todayRecord);
  });
});

describe("habitRuleReport (import / diagnostics)", () => {
  it("flags days, today and tomorrow below the 2-habit minimum", () => {
    const hs: Habit[] = [
      { id: "a", createdOn: d(3) },
      { id: "b", createdOn: d(5) },
    ];
    const r = habitRuleReport(hs, START, d(8));
    expect(r.daysBelowMinimum).toEqual([d(0), d(1), d(2), d(3), d(4)]);
    expect(r.todayBelowMinimum).toBe(false);
    expect(habitRuleReport([{ id: "a", createdOn: START }], START, d(2))).toMatchObject({
      todayBelowMinimum: true,
      tomorrowBelowMinimum: true,
    });
  });
  it("is clean for a normal log", () => {
    expect(habitRuleReport(base(), START, today)).toEqual({ daysBelowMinimum: [], todayBelowMinimum: false, tomorrowBelowMinimum: false });
    expect(MIN_HABITS).toBe(2);
  });
  it("evaluate counts days below the minimum as a diagnostic", () => {
    const ev = evaluate(makeLog({ habitCount: 1, counts: [1, 1, 1] }), d(2));
    expect(ev.diagnostics.daysBelowMinHabits).toBe(3);
    expect(ev.streak.current).toBe(0);
    expect(evaluate(makeLog({ counts: run(3) }), d(2)).diagnostics.daysBelowMinHabits).toBe(0);
  });
});

describe("paused days earn no credit (confirmed rule 1)", () => {
  it("ticks on a paused day: no streak, no total, no heat, no perfect day, never breaks", () => {
    const ev = evaluate(makeLog({ counts: [...run(5), 4, 2], pauses: [pause(5)] }), d(6));
    expect(ev.days[5]).toMatchObject({ status: "paused", level: 0, perfect: false, completed: 4 });
    expect(ev.streak.current).toBe(6); // 5 + day 6, pause neutral
    expect(ev.totals).toEqual({ completedDays: 6, perfectDays: 0 });
    expect(ev.breaks).toEqual([]);
  });
});

describe("compensation stays pending until completed (confirmed rule 3)", () => {
  const r = { ...restore(10), usedOn: d(11), compensation: { dueDate: d(16) } }; // d(11) = Mon Jan 12, d(16) = Sat Jan 17
  it("is pending upcoming -> due -> overdue and never expires", () => {
    const status = (day: number) => compensations([r], d(day))[0];
    expect(status(12)).toMatchObject({ status: "upcoming", pending: true });
    expect(status(16)).toMatchObject({ status: "due", pending: true });
    expect(status(17)).toMatchObject({ status: "due", pending: true });
    expect(status(18)).toMatchObject({ status: "overdue", pending: true });
    expect(status(400)).toMatchObject({ status: "overdue", pending: true });
  });
  it("can be completed on ANY later Saturday or Sunday, with no deadline", () => {
    const sat = d(16);
    const done = completeCompensation([r], r.missedDate, sat);
    expect(done?.[0].compensation.completedOn).toBe(sat);
    expect(compensations(done ?? [], sat)[0]).toMatchObject({ status: "done", pending: false });
    // months later, on a Sunday: still allowed
    const sunday = Array.from({ length: 7 }, (_, i) => d(300 + i)).find((k) => dayOfWeek(k) === 0) as string;
    expect(completeCompensation([r], r.missedDate, sunday)?.[0].compensation.completedOn).toBe(sunday);
  });
  it("cannot be completed on a weekday", () => {
    expect(completeCompensation([r], r.missedDate, d(14))).toBeNull(); // Wed Jan 15
  });
  it("has no effect on the streak whether done or not", () => {
    const log = makeLog({ counts: [...run(10), 0, 2, 2], restores: [r] });
    const a = evaluate(log, d(12));
    const done = completeCompensation(log.restores, r.missedDate, d(16));
    expect(done).not.toBeNull();
    expect(evaluate({ ...log, restores: done ?? [] }, d(12)).streak).toEqual(a.streak);
  });
});
