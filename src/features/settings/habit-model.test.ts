import { describe, expect, it } from "vitest";
import { addHabit, removeHabit } from "@/storage/mutations";
import { day, must, onboarded } from "@/storage/test-support";
import { buildHabitManagement } from "./habit-model";

describe("buildHabitManagement", () => {
  it("lists the four defaults, all removable, with the daily requirement", () => {
    const m = buildHabitManagement(onboarded(), day(3));
    expect(m.habits.map((h) => [h.name, h.status, h.canRemove])).toEqual([
      ["Cybersecurity", "active", true],
      ["DSA", "active", true],
      ["Workout", "active", true],
      ["Tech News", "active", true],
    ]);
    expect(m.today).toEqual({ total: 4, required: 2 });
    expect(m.tomorrow).toEqual({ total: 4, required: 2 });
    expect(m.changesTomorrow).toBe(false);
  });

  it("an added habit waits for tomorrow and raises tomorrow's requirement only", () => {
    let d = onboarded();
    d = must(addHabit(d, { name: "Reading", icon: "book-open" }, day(3))).data;
    d = must(addHabit(d, { name: "English", icon: "languages" }, day(3))).data;
    const m = buildHabitManagement(d, day(3));
    expect(m.habits.slice(-2).map((h) => [h.name, h.status])).toEqual([["Reading", "starting"], ["English", "starting"]]);
    expect(m.today).toEqual({ total: 4, required: 2 });
    expect(m.tomorrow).toEqual({ total: 6, required: 3 });
    expect(m.changesTomorrow).toBe(true);
    // tomorrow it is just an active habit
    const next = buildHabitManagement(d, day(4));
    expect(next.habits.every((h) => h.status === "active")).toBe(true);
    expect(next.today).toEqual({ total: 6, required: 3 });
  });

  it("a removed habit shows as ending today and disappears tomorrow", () => {
    const d = must(removeHabit(onboarded(), "workout", day(3))).data;
    const m = buildHabitManagement(d, day(3));
    expect(m.habits.find((h) => h.id === "workout")).toMatchObject({ status: "ending", canRemove: false });
    expect(m.tomorrow.total).toBe(3);
    expect(m.changesTomorrow).toBe(true);
    const next = buildHabitManagement(d, day(4));
    expect(next.habits.map((h) => h.id)).not.toContain("workout");
    expect(next.changesTomorrow).toBe(false);
  });

  it("at the 2-habit floor nothing can be removed", () => {
    const m = buildHabitManagement(onboarded(day(0), 2), day(3));
    expect(m.habits.map((h) => h.canRemove)).toEqual([false, false]);
    expect(m.today.required).toBe(2);
    // 3 habits: removable down to 2, then locked
    const three = buildHabitManagement(onboarded(day(0), 3), day(3));
    expect(three.habits.every((h) => h.canRemove)).toBe(true);
    const after = buildHabitManagement(must(removeHabit(onboarded(day(0), 3), "dsa", day(3))).data, day(3));
    expect(after.habits.filter((h) => h.status === "active").every((h) => !h.canRemove)).toBe(true);
  });

  it("a habit added today and removed again today leaves no trace", () => {
    let d = must(addHabit(onboarded(), { name: "Reading", icon: "book-open" }, day(3))).data;
    d = must(removeHabit(d, "reading", day(3))).data;
    expect(buildHabitManagement(d, day(3)).habits).toHaveLength(4);
  });
});
