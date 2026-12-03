import { describe, expect, it } from "vitest";
import { dueReminder, markSent, reminderCopy, validateLedger, type ReminderInput } from "./reminders";

const at = (h: number, m = 0) => new Date(2026, 9, 12, h, m);
const base = (over: Partial<ReminderInput> = {}): ReminderInput => ({ now: at(9), today: "2026-10-12", enabled: true, dayState: "open", remaining: 2, sent: null, ...over });

describe("dueReminder", () => {
  it("morning window 08:00-12:00 asks to keep the streak alive", () => {
    expect(dueReminder(base({ now: at(7, 59) }))).toBeNull();
    for (const h of [8, 9, 11]) expect(dueReminder(base({ now: at(h) }))).toMatchObject({ kind: "morning", body: "Keep the streak alive today." });
    expect(dueReminder(base({ now: at(12) }))).toBeNull();
  });

  it("evening window 19:00-22:00 uses the spec wording by how close you are", () => {
    expect(dueReminder(base({ now: at(18, 59) }))).toBeNull();
    expect(dueReminder(base({ now: at(19), remaining: 1 }))).toMatchObject({ kind: "evening", body: "You're 1 task away from maintaining your streak." });
    expect(dueReminder(base({ now: at(20), remaining: 2 }))).toMatchObject({ kind: "evening", body: "You're close to maintaining today's streak." });
    expect(dueReminder(base({ now: at(22) }))).toBeNull();
  });

  it("stays quiet when off, when the day is met, paused or not started, or nothing remains", () => {
    expect(dueReminder(base({ enabled: false }))).toBeNull();
    for (const dayState of ["met", "paused", "inactive"] as const) expect(dueReminder(base({ dayState }))).toBeNull();
    expect(dueReminder(base({ remaining: 0 }))).toBeNull();
  });

  it("shows each reminder once a day, and starts fresh the next day", () => {
    const sent = markSent(null, "2026-10-12", "morning");
    expect(dueReminder(base({ sent }))).toBeNull();
    expect(dueReminder(base({ now: at(20), sent }))).toMatchObject({ kind: "evening" }); // evening is separate
    expect(dueReminder(base({ now: new Date(2026, 9, 13, 9), today: "2026-10-13", sent }))).toMatchObject({ kind: "morning" });
  });
});

describe("ledger", () => {
  it("markSent keeps today's other flag and resets across days", () => {
    const a = markSent(null, "2026-10-12", "morning");
    expect(markSent(a, "2026-10-12", "evening")).toEqual({ date: "2026-10-12", morning: true, evening: true });
    expect(markSent(a, "2026-10-13", "evening")).toEqual({ date: "2026-10-13", evening: true });
  });
  it("validateLedger accepts only the expected shape", () => {
    expect(validateLedger({ date: "2026-10-12", morning: true, junk: 1 })).toEqual({ date: "2026-10-12", morning: true });
    expect(validateLedger({ date: "yesterday" })).toBeNull();
    expect(validateLedger(null)).toBeNull();
    expect(validateLedger({ date: "2026-10-12", morning: "yes" })).toEqual({ date: "2026-10-12" });
  });
  it("copy never quotes the number of habits wrongly", () => {
    expect(reminderCopy("evening", 1).body).toContain("1 task away");
    expect(reminderCopy("evening", 3).body).not.toContain("1 task");
  });
});
