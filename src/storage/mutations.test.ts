import { describe, expect, it } from "vitest";
import { evaluate } from "@/domain/evaluate";
import { addDays, dayOfWeek } from "@/domain/dates";
import { activeOn } from "@/domain/habits";
import { deepFreeze } from "@/domain/test-support";
import {
  addHabit,
  completeOnboarding,
  completeWeekendCompensation,
  editHabit,
  habitIdFor,
  habitListFor,
  markChallengeSeen,
  markMilestoneSeen,
  removeHabit,
  renameUser,
  schedulePause,
  setNewsPreference,
  startChallenge,
  toEngineInput,
  toggleHabit,
  undoHabitRemoval,
  updateSettings,
  restoreStreak,
} from "./mutations";
import { emptyAppData } from "./schema";
import { D0, day, must, onboarded, tickDay, withRun } from "./test-support";

const fresh = () => emptyAppData();
const two = [
  { name: "Cybersecurity", icon: "shield" as const },
  { name: "DSA", icon: "code" as const },
];

describe("completeOnboarding", () => {
  it("creates the profile; default habits keep stable ids; habits start TODAY (no day has begun)", () => {
    const { data } = must(completeOnboarding(fresh(), { name: "  Asha  ", habits: two, startChallenge: true }, D0));
    expect(data.user).toEqual({ name: "Asha", createdAt: D0 });
    expect(data.habits.map((h) => [h.id, h.isDefault, h.createdOn])).toEqual([
      ["cybersecurity", true, D0],
      ["dsa", true, D0],
    ]);
    expect(data.challengeStarts).toEqual([{ tier: 100, startedOn: D0 }]);
  });

  it("requires at least 2 habits (confirmed rule 4)", () => {
    expect(completeOnboarding(fresh(), { name: "A", habits: [], startChallenge: false }, D0)).toEqual({ ok: false, code: "min-habits" });
    expect(completeOnboarding(fresh(), { name: "A", habits: two.slice(0, 1), startChallenge: false }, D0)).toEqual({ ok: false, code: "min-habits" });
  });

  it("validates the name and habits", () => {
    const c = (name: string, habits = two) => completeOnboarding(fresh(), { name, habits, startChallenge: false }, D0);
    expect(c("   ")).toEqual({ ok: false, code: "name-required" });
    expect(c("x".repeat(41))).toEqual({ ok: false, code: "name-too-long" });
    expect(c("A", [two[0], { name: "cybersecurity", icon: "code" }])).toEqual({ ok: false, code: "duplicate-habit" });
    expect(c("A", [two[0], { name: "", icon: "code" }])).toEqual({ ok: false, code: "bad-habit" });
    expect(c("A", [two[0], { name: "X", icon: "bogus" as never }])).toEqual({ ok: false, code: "bad-habit" });
  });

  it("custom habits get a slug id; the challenge is optional; can't onboard twice", () => {
    const { data } = must(completeOnboarding(fresh(), { name: "A", habits: [two[0], { name: "Deep Work!", icon: "brain" }], startChallenge: false }, D0));
    expect(data.habits[1]).toMatchObject({ id: "deep-work", isDefault: false });
    expect(data.challengeStarts).toEqual([]);
    expect(completeOnboarding(data, { name: "B", habits: two, startChallenge: false }, D0)).toEqual({ ok: false, code: "already-onboarded" });
  });

  it("habitIdFor is stable, URL-safe, and avoids clashes", () => {
    expect(habitIdFor("Deep Work", new Set())).toBe("deep-work");
    expect(habitIdFor("Deep Work", new Set(["deep-work"]))).toBe("deep-work-2");
    expect(habitIdFor("!!!", new Set())).toBe("habit");
    expect(habitIdFor("Café Time", new Set())).toBe("cafe-time");
  });
});

describe("toggleHabit: today only, never on a paused day", () => {
  it("ticks and un-ticks today, and an empty entry is not left behind", () => {
    const a = must(toggleHabit(onboarded(), "dsa", D0)).data;
    expect(a.entries).toEqual([{ date: D0, completedHabitIds: ["dsa"] }]);
    const b = must(toggleHabit(a, "dsa", D0)).data;
    expect(b.entries).toEqual([]);
  });

  it("refusals: not onboarded, unknown, not active today (starts tomorrow / ended), paused today", () => {
    expect(toggleHabit(fresh(), "dsa", D0)).toEqual({ ok: false, code: "not-onboarded" });
    expect(toggleHabit(onboarded(), "nope", D0)).toEqual({ ok: false, code: "not-found" });

    const added = must(addHabit(onboarded(), { name: "Reading", icon: "book-open" }, day(5))).data;
    expect(toggleHabit(added, "reading", day(5))).toEqual({ ok: false, code: "not-active-today" }); // starts tomorrow
    expect(toggleHabit(added, "reading", day(6))).toMatchObject({ ok: true });

    const removed2 = must(removeHabit(added, "tech-news", day(5))).data;
    expect(toggleHabit(removed2, "tech-news", day(5))).toMatchObject({ ok: true }); // still active today
    expect(toggleHabit(removed2, "tech-news", day(6))).toEqual({ ok: false, code: "not-active-today" });

    const paused = must(schedulePause(withRun(onboarded(), 5), "Travel", day(4))).data;
    expect(toggleHabit(paused, "dsa", day(5))).toEqual({ ok: false, code: "paused-today" });
  });

  it("does not mutate its input", () => {
    const frozen = deepFreeze(onboarded());
    expect(() => toggleHabit(frozen, "dsa", D0)).not.toThrow();
  });

  it("ticking drives the engine: 2 of 4 ticks is a success", () => {
    const data = tickDay(onboarded(), 0, 2);
    const ev = evaluate(toEngineInput(data)!, D0);
    expect(ev.todayRecord?.status).toBe("success");
    expect(ev.streak.current).toBe(1);
  });
});

describe("habit management (confirmed rules 4 and 5)", () => {
  const today = day(10);
  const base = () => withRun(onboarded(), 10);

  it("an added habit starts tomorrow: today's list and progress don't change", () => {
    const data = tickDay(base(), 10, 2);
    const before = evaluate(toEngineInput(data)!, today).todayRecord;
    const added = must(addHabit(data, { name: "  Reading ", icon: "book-open" }, today)).data;
    expect(added.habits.at(-1)).toMatchObject({ id: "reading", name: "Reading", createdOn: day(11), isDefault: false });
    expect(evaluate(toEngineInput(added)!, today).todayRecord).toEqual(before);
    expect(habitListFor(added, today).today).toHaveLength(4);
    expect(habitListFor(added, today).startingTomorrow.map((h) => h.id)).toEqual(["reading"]);
    expect(evaluate(toEngineInput(added)!, day(11)).todayRecord).toMatchObject({ total: 5, required: 3 });
  });

  it("a removed habit ends tomorrow, history intact; can be undone the same day", () => {
    const removed = must(removeHabit(base(), "tech-news", today)).data;
    expect(habitListFor(removed, today).endingTomorrow.map((h) => h.id)).toEqual(["tech-news"]);
    expect(activeOn(removed.habits, today)).toHaveLength(4);
    expect(activeOn(removed.habits, day(11))).toHaveLength(3);
    expect(undoHabitRemoval(removed, "tech-news", today)).toEqual({ ok: true, data: base() });
    expect(undoHabitRemoval(removed, "tech-news", day(11))).toEqual({ ok: false, code: "nothing-pending" });
  });

  it("never allows fewer than 2 active habits", () => {
    expect(removeHabit(onboarded(D0, 2), "dsa", today)).toEqual({ ok: false, code: "min-habits" });
    const d = must(removeHabit(onboarded(D0, 3), "dsa", today)).data;
    expect(removeHabit(d, "cybersecurity", today)).toEqual({ ok: false, code: "min-habits" });
  });

  it("names: required, trimmed, <= 40, unique among live habits (case-insensitive), reusable after removal takes effect", () => {
    const b = base();
    expect(addHabit(b, { name: " ", icon: "book-open" }, today)).toEqual({ ok: false, code: "name-required" });
    expect(addHabit(b, { name: "x".repeat(41), icon: "book-open" }, today)).toEqual({ ok: false, code: "name-too-long" });
    expect(addHabit(b, { name: "dsa", icon: "code" }, today)).toEqual({ ok: false, code: "duplicate-name" });
    expect(addHabit(b, { name: "Reading", icon: "nope" as never }, today)).toEqual({ ok: false, code: "bad-icon" });
    const removed = must(removeHabit(b, "dsa", today)).data;
    expect(addHabit(removed, { name: "DSA", icon: "code" }, today)).toEqual({ ok: false, code: "duplicate-name" }); // still counts today
    const later = addHabit(removed, { name: "DSA", icon: "code" }, day(12));
    expect(later).toMatchObject({ ok: true });
    if (later.ok) expect(later.data.habits.at(-1)?.id).toBe("dsa-2"); // fresh id: the old habit's history stays separate
  });

  it("editing a name/icon is immediate and keeps history (ids don't change)", () => {
    const data = tickDay(base(), 10, 2);
    const edited = must(editHabit(data, "dsa", { name: "Algorithms", icon: "brain" }, today)).data;
    expect(edited.habits.find((h) => h.id === "dsa")).toMatchObject({ name: "Algorithms", icon: "brain" });
    expect(edited.entries).toEqual(data.entries);
    expect(editHabit(data, "dsa", { name: "Workout" }, today)).toEqual({ ok: false, code: "duplicate-name" });
    expect(editHabit(data, "nope", { name: "X" }, today)).toEqual({ ok: false, code: "not-found" });
    expect(editHabit(data, "dsa", { name: "" }, today)).toEqual({ ok: false, code: "name-required" });
  });
});

describe("renameUser", () => {
  it("changes only the display name: trimmed, collapsed, and the start date and history stay", () => {
    const data = withRun(onboarded(), 5, 2);
    const next = must(renameUser(data, "  Saanvi   K ")).data;
    expect(next.user).toEqual({ ...data.user, name: "Saanvi K" });
    expect(next.entries).toEqual(data.entries);
    expect(next.habits).toEqual(data.habits);
  });
  it("refuses empty or over-long names, and before onboarding", () => {
    expect(renameUser(onboarded(), "   ")).toEqual({ ok: false, code: "name-required" });
    expect(renameUser(onboarded(), "x".repeat(41))).toEqual({ ok: false, code: "name-too-long" });
    expect(renameUser(fresh(), "Asha")).toEqual({ ok: false, code: "not-onboarded" });
  });
});

describe("pause, restore, compensation, challenge", () => {
  it("pause: tomorrow only, one per month, reason required", () => {
    const d = withRun(onboarded(), 5);
    expect(schedulePause(d, undefined, day(4))).toEqual({ ok: false, code: "reason-required" });
    const p = must(schedulePause(d, "Exam", day(4))).data;
    expect(p.pauses).toEqual([{ date: day(5), reason: "Exam", createdOn: day(4) }]);
    expect(schedulePause(p, "Exam", day(4))).toEqual({ ok: false, code: "already-scheduled" });
    expect(schedulePause(p, "Exam", day(6))).toEqual({ ok: false, code: "quota-used" });
    expect(schedulePause(emptyAppData(), "Exam", day(4))).toEqual({ ok: false, code: "not-onboarded" });
  });

  it("restore: yesterday only, a reason, once per month; builds the weekend compensation", () => {
    // 10 good days, miss day 10, today = day 11 (Mon Jan 12)
    const d = withRun(onboarded(), 10);
    expect(restoreStreak(d, "Illness", day(10))).toEqual({ ok: false, code: "nothing-to-restore" }); // day 10 is still open
    expect(restoreStreak(d, undefined, day(11))).toEqual({ ok: false, code: "reason-required" });
    const r = must(restoreStreak(d, "Illness", day(11))).data;
    expect(r.restores).toEqual([{ missedDate: day(10), usedOn: day(11), reason: "Illness", compensation: { dueDate: day(16) } }]);
    expect(evaluate(toEngineInput(r)!, day(11)).streak.current).toBe(10);
    expect(restoreStreak(r, "Illness", day(11))).toEqual({ ok: false, code: "nothing-to-restore" });
  });

  it("compensation completes on a later Saturday/Sunday only, stays pending otherwise", () => {
    const r = must(restoreStreak(withRun(onboarded(), 10), "Illness", day(11))).data; // restored Mon Jan 12
    expect(completeWeekendCompensation(r, day(10), day(13))).toEqual({ ok: false, code: "not-completable" }); // Wed
    const done = must(completeWeekendCompensation(r, day(10), day(16))).data; // Sat Jan 17
    expect(done.restores[0].compensation.completedOn).toBe(day(16));
    expect(completeWeekendCompensation(done, day(10), day(17))).toEqual({ ok: false, code: "not-completable" }); // already done
    // months later, on a Sunday: still allowed (no deadline)
    const sunday = Array.from({ length: 7 }, (_, i) => day(300 + i)).find((k) => dayOfWeek(k) === 0) as string;
    expect(completeWeekendCompensation(r, day(10), sunday)).toMatchObject({ ok: true });
  });

  it("startChallenge only accepts the tier that is offered", () => {
    const d = onboarded(); // 100 already started
    expect(startChallenge(d, 200, D0)).toEqual({ ok: false, code: "not-offered" });
    const noChallenge = { ...d, challengeStarts: [] };
    expect(startChallenge(noChallenge, 200, D0)).toEqual({ ok: false, code: "not-offered" });
    expect(must(startChallenge(noChallenge, 100, D0)).data.challengeStarts).toEqual([{ tier: 100, startedOn: D0 }]);
    // finish 100 -> 200 offered
    const hundred = { ...withRun(onboarded(), 100) };
    expect(must(startChallenge(hundred, 200, day(100))).data.challengeStarts.at(-1)).toEqual({ tier: 200, startedOn: day(100) });
  });

  it("the Q2 rule end to end: 100 done, next task -> 101/200; a break -> 0/200", () => {
    let d = must(startChallenge(withRun(onboarded(), 100), 200, day(100))).data;
    d = tickDay(d, 100, 2);
    expect(evaluate(toEngineInput(d)!, day(100)).challenge).toMatchObject({ activeTier: 200, progress: 101 });
    // skip two days: streak breaks, same tier shows 0
    const broken = evaluate(toEngineInput(d)!, day(103));
    expect(broken.challenge).toMatchObject({ activeTier: 200, progress: 0 });
  });
});

describe("celebrations and settings", () => {
  it("milestones/challenges are marked seen once, sorted", () => {
    let d = onboarded();
    d = markMilestoneSeen(markMilestoneSeen(markMilestoneSeen(d, 30), 7), 7);
    expect(d.celebrations.milestonesSeen).toEqual([7, 30]);
    expect(markChallengeSeen(markChallengeSeen(d, 100), 100).celebrations.challengesSeen).toEqual([100]);
  });
  it("settings and news preferences update immutably", () => {
    const d = deepFreeze(onboarded());
    expect(updateSettings(d, { notifications: true, location: "Udupi" }).settings).toMatchObject({ notifications: true, location: "Udupi", weather: false });
    expect(setNewsPreference(d, "AI", false).newsPreferences).toMatchObject({ AI: false, Cloud: true });
  });
  it("addDays sanity for date plumbing", () => expect(addDays(D0, 1)).toBe(day(1)));
});

describe("setNewsPreference keeps at least one category on", () => {
  it("refuses to turn off the last enabled category", () => {
    let d = onboarded();
    for (const c of ["AI", "Cybersecurity", "Programming", "Cloud"] as const) d = setNewsPreference(d, c, false);
    expect(d.newsPreferences).toEqual({ AI: false, Cybersecurity: false, Programming: false, Cloud: false, Startups: true });
    expect(setNewsPreference(d, "Startups", false)).toBe(d);
    expect(setNewsPreference(d, "AI", true).newsPreferences.AI).toBe(true);
  });
});
