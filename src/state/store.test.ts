import { describe, expect, it } from "vitest";
import { evaluate } from "@/domain/evaluate";
import { AppRepository, MemoryStore, toEngineInput } from "@/storage";
import { FlakyStore } from "@/storage/test-support";
import { createAppStore } from "./store";

const setup = (store = new MemoryStore(), at = "2026-03-02T10:00:00") => {
  let clock = new Date(at);
  const repository = new AppRepository(store, () => clock);
  const app = createAppStore({ repository, now: () => clock, appVersion: "9.9.9", timeZone: "Asia/Calcutta" });
  return { app, store, repository, setClock: (iso: string) => (clock = new Date(iso)) };
};
const habits = [
  { name: "Cybersecurity", icon: "shield" as const },
  { name: "DSA", icon: "code" as const },
  { name: "Workout", icon: "dumbbell" as const },
];

describe("app store", () => {
  it("starts loading, then hydrates a fresh install as ready + empty", () => {
    const { app } = setup();
    expect(app.getState().status).toBe("loading");
    app.getState().hydrate();
    expect(app.getState()).toMatchObject({ status: "ready", today: "2026-03-02" });
    expect(app.getState().data.user).toBeNull();
  });

  it("persists every change and a new store sees it", () => {
    const { app, store } = setup();
    app.getState().hydrate();
    expect(app.getState().completeOnboarding({ name: "Asha", habits, startChallenge: true }).ok).toBe(true);
    expect(app.getState().toggleHabit("dsa").ok).toBe(true);
    const second = setup(store).app;
    second.getState().hydrate();
    expect(second.getState().data.entries).toEqual([{ date: "2026-03-02", completedHabitIds: ["dsa"] }]);
  });

  it("returns rule refusals untouched and does not save them", () => {
    const { app, store } = setup();
    app.getState().hydrate();
    app.getState().completeOnboarding({ name: "Asha", habits, startChallenge: false });
    const before = JSON.stringify([...store.map]);
    expect(app.getState().removeHabit("nope")).toEqual({ ok: false, code: "not-found" });
    expect(app.getState().schedulePause(undefined)).toEqual({ ok: false, code: "reason-required" });
    expect(JSON.stringify([...store.map])).toBe(before);
  });

  it("a failed save is not applied and is reported", () => {
    const flaky = new FlakyStore();
    const { app } = setup(flaky);
    app.getState().hydrate();
    app.getState().completeOnboarding({ name: "Asha", habits, startChallenge: false });
    flaky.failAt = flaky.writes + 1;
    const res = app.getState().toggleHabit("dsa");
    expect(res).toEqual({ ok: false, code: "save-failed" });
    expect(app.getState().data.entries).toEqual([]);
    expect(app.getState().saveError).toMatch(/storage/i);
    flaky.failAt = null;
    expect(app.getState().toggleHabit("dsa").ok).toBe(true);
    expect(app.getState().saveError).toBeNull();
  });

  it("refreshToday follows the clock (midnight / returning to the app)", () => {
    const { app, setClock } = setup();
    app.getState().hydrate();
    setClock("2026-03-02T23:59:59");
    app.getState().refreshToday();
    expect(app.getState().today).toBe("2026-03-02");
    setClock("2026-03-03T00:00:01");
    app.getState().refreshToday();
    expect(app.getState().today).toBe("2026-03-03");
  });

  it("midnight rolls the day: yesterday's progress is final, today starts open", () => {
    const { app, setClock } = setup();
    app.getState().hydrate();
    app.getState().completeOnboarding({ name: "Asha", habits, startChallenge: true });
    app.getState().toggleHabit("dsa");
    app.getState().toggleHabit("workout");
    setClock("2026-03-03T00:00:05");
    app.getState().refreshToday();
    const s = app.getState();
    const ev = evaluate(toEngineInput(s.data)!, s.today);
    expect(ev.days.map((d) => d.status)).toEqual(["success", "open"]);
    expect(ev.streak.current).toBe(1);
  });

  it("export -> erase -> restore round-trips through the store, with undo", () => {
    const { app } = setup();
    app.getState().hydrate();
    app.getState().completeOnboarding({ name: "Asha", habits, startChallenge: true });
    app.getState().toggleHabit("dsa");
    const original = app.getState().data;

    const { json, filename } = app.getState().exportBackup();
    expect(filename).toBe("iron-mind-backup-2026-03-02.json");
    expect(JSON.parse(json).appVersion).toBe("9.9.9");

    expect(app.getState().eraseAll()).toEqual({ ok: true, undoAvailable: true });
    expect(app.getState().data.user).toBeNull();
    expect(app.getState().undo?.reason).toBe("reset");

    const insp = app.getState().inspectBackupText(json);
    if (!insp.ok) throw new Error("expected ok");
    expect(insp.preview.replaces).toBeNull();
    expect(app.getState().restoreBackup(insp)).toMatchObject({ ok: true });
    expect(app.getState().data).toEqual(original);

    expect(app.getState().undoRestore()).toMatchObject({ ok: true });
    expect(app.getState().data.user).toBeNull(); // undo of the restore = the erased state
  });

  it("corrupt storage is surfaced, never overwritten, and recoverable by import", () => {
    const { app, store, repository } = setup();
    app.getState().hydrate();
    app.getState().completeOnboarding({ name: "Asha", habits, startChallenge: false });
    const { json } = app.getState().exportBackup();
    store.map.set("ironmind_daily_entries", "{broken");
    app.getState().hydrate();
    expect(app.getState().status).toBe("corrupt");
    expect(app.getState().problem).toContain("ironmind_daily_entries");
    expect(app.getState().toggleHabit("dsa")).toEqual({ ok: false, code: "save-failed" }); // blocked while unreadable
    expect(store.map.get("ironmind_daily_entries")).toBe("{broken");
    expect(app.getState().exportRawData().json).toContain("{broken");

    const insp = app.getState().inspectBackupText(json);
    if (!insp.ok) throw new Error("expected ok");
    expect(app.getState().restoreBackup(insp)).toMatchObject({ ok: false, code: "current-data-unreadable" });
    expect(app.getState().restoreBackup(insp, { overwriteUnreadable: true })).toMatchObject({ ok: true });
    expect(app.getState().status).toBe("ready");
    expect(repository.load().status).toBe("ok");
  });

  it("no storage -> unavailable", () => {
    const repository = new AppRepository(null);
    const app = createAppStore({ repository });
    app.getState().hydrate();
    expect(app.getState().status).toBe("unavailable");
  });
});
