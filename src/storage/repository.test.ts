import { describe, expect, it } from "vitest";
import { STORAGE_KEYS } from "./keys";
import { migrate, checkVersion } from "./migrations";
import { AppRepository, MemoryStore, fromKeyValues, toKeyValues } from "./repository";
import { CURRENT_SCHEMA_VERSION, emptyAppData } from "./schema";
import { FlakyStore, onboarded, repo, withRun } from "./test-support";

describe("AppRepository", () => {
  it("a fresh install loads as empty", () => {
    const { repo: r } = repo();
    const res = r.load();
    expect(res.status).toBe("empty");
  });

  it("saves and loads the same data", () => {
    const { repo: r } = repo();
    const data = withRun(onboarded(), 12);
    expect(r.save(data)).toEqual({ ok: true });
    const res = r.load();
    expect(res.status).toBe("ok");
    if (res.status === "ok") expect(res.data).toEqual(data);
  });

  it("uses the spec's ironmind_* keys and no derived streak key", () => {
    const { repo: r, store } = repo();
    r.save(onboarded());
    const keys = [...(store as MemoryStore).map.keys()].sort();
    expect(keys).toEqual(
      [
        "ironmind_challenge",
        "ironmind_daily_entries",
        "ironmind_habits",
        "ironmind_meta",
        "ironmind_milestones",
        "ironmind_news_preferences",
        "ironmind_pauses",
        "ironmind_restores",
        "ironmind_settings",
        "ironmind_user",
      ].sort(),
    );
    expect(keys).not.toContain("ironmind_streak");
    const meta = JSON.parse((store as MemoryStore).map.get(STORAGE_KEYS.meta) as string);
    expect(meta).toEqual({ schemaVersion: CURRENT_SCHEMA_VERSION, updatedAt: "2026-02-01T10:00:00.000Z" });
  });

  it("only rewrites keys that changed", () => {
    const store = new FlakyStore();
    const r = new AppRepository(store, () => new Date("2026-02-01T00:00:00Z"));
    const data = withRun(onboarded(), 3);
    r.save(data);
    const first = store.writes;
    expect(first).toBe(10); // 9 data keys + meta
    r.save(data);
    expect(store.writes - first).toBe(1); // meta only
    r.save({ ...data, settings: { ...data.settings, notifications: true } });
    expect(store.writes - first).toBe(3); // meta + settings (+1 meta from previous save)
  });

  it("a corrupt key is reported and left UNTOUCHED", () => {
    const { repo: r, store } = repo();
    r.save(onboarded());
    (store as MemoryStore).map.set(STORAGE_KEYS.entries, "{not json");
    const res = r.load();
    expect(res).toMatchObject({ status: "corrupt", problems: [{ key: STORAGE_KEYS.entries }] });
    expect((store as MemoryStore).map.get(STORAGE_KEYS.entries)).toBe("{not json");
  });

  it("a key with the wrong shape is reported with a readable path", () => {
    const { repo: r, store } = repo();
    r.save(onboarded());
    (store as MemoryStore).map.set(STORAGE_KEYS.habits, JSON.stringify([{ id: "x", name: "", icon: "nope", isDefault: true, createdOn: "2026-13-01" }]));
    const res = r.load();
    expect(res.status).toBe("corrupt");
    if (res.status === "corrupt") expect(res.issues.map((i) => i.path)).toContain("habits[0].name");
  });

  it("data from a newer app version is refused, not guessed at", () => {
    const { repo: r, store } = repo();
    r.save(onboarded());
    (store as MemoryStore).map.set(STORAGE_KEYS.meta, JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION + 1 }));
    expect(r.load()).toEqual({ status: "newer-version", found: CURRENT_SCHEMA_VERSION + 1, supported: CURRENT_SCHEMA_VERSION });
  });

  it("an unreadable schema version is corrupt", () => {
    const { repo: r, store } = repo();
    r.save(onboarded());
    (store as MemoryStore).map.set(STORAGE_KEYS.meta, JSON.stringify({ schemaVersion: "x" }));
    expect(r.load().status).toBe("corrupt");
  });

  it("missing optional keys load with defaults (a store from before a key existed)", () => {
    const { repo: r, store } = repo();
    r.save(onboarded());
    (store as MemoryStore).map.delete(STORAGE_KEYS.newsPreferences);
    (store as MemoryStore).map.delete(STORAGE_KEYS.milestones);
    const res = r.load();
    expect(res.status).toBe("ok");
    if (res.status === "ok") {
      expect(res.data.newsPreferences).toEqual(emptyAppData().newsPreferences);
      expect(res.data.celebrations).toEqual({ milestonesSeen: [], challengesSeen: [] });
    }
  });

  it("no storage (SSR / blocked) -> unavailable, and saving says so", () => {
    const r = new AppRepository(null);
    expect(r.load()).toEqual({ status: "unavailable" });
    expect(r.save(emptyAppData())).toMatchObject({ ok: false, code: "unavailable" });
    expect(r.available).toBe(false);
  });

  it("refuses to save invalid data and writes nothing", () => {
    const { repo: r, store } = repo();
    const bad = { ...onboarded(), habits: [{ id: "", name: "x", icon: "shield", isDefault: false, createdOn: "2026-01-01" }] } as never;
    expect(r.save(bad)).toMatchObject({ ok: false, code: "invalid" });
    expect((store as MemoryStore).map.size).toBe(0);
  });

  it("a write that fails half-way (disk full) rolls back what it already wrote", () => {
    const store = new FlakyStore();
    const r = new AppRepository(store, () => new Date("2026-02-01T00:00:00Z"));
    const base = onboarded();
    r.save(base);
    const snapshot = new Map(store.map);
    const next = withRun(base, 5);
    store.failAt = store.writes + 3; // fail on the 3rd write of the next save
    const res = r.save({ ...next, settings: { ...next.settings, notifications: true } });
    expect(res).toMatchObject({ ok: false, code: "quota" });
    expect(new Map(store.map)).toEqual(snapshot);
    const loaded = r.load();
    expect(loaded.status === "ok" && loaded.data).toEqual(base);
  });

  it("clear removes every key; clear(false) keeps the undo snapshot", () => {
    const { repo: r, store } = repo();
    const data = onboarded();
    r.save(data);
    r.writeRollback(data, "reset");
    r.clear(false);
    expect([...(store as MemoryStore).map.keys()]).toEqual([STORAGE_KEYS.rollback]);
    r.clear(true);
    expect((store as MemoryStore).map.size).toBe(0);
  });

  it("rollback snapshot round-trips and invalid snapshots read as none", () => {
    const { repo: r, store } = repo();
    const data = withRun(onboarded(), 4);
    expect(r.readRollback()).toBeNull();
    expect(r.writeRollback(data, "import")).toEqual({ ok: true });
    expect(r.readRollback()).toMatchObject({ reason: "import", data });
    (store as MemoryStore).map.set(STORAGE_KEYS.rollback, JSON.stringify({ savedAt: "x", reason: "import", data: { nope: 1 } }));
    expect(r.readRollback()).toBeNull();
    (store as MemoryStore).map.set(STORAGE_KEYS.rollback, "garbage");
    expect(r.readRollback()).toBeNull();
  });

  it("an undo snapshot that can't be written reports a clear error", () => {
    const store = new FlakyStore();
    store.failAt = 1;
    const r = new AppRepository(store);
    expect(r.writeRollback(onboarded(), "import")).toMatchObject({ ok: false, code: "quota" });
  });

  it("toKeyValues and fromKeyValues are inverses", () => {
    const data = withRun(onboarded(), 6);
    const kv = JSON.parse(JSON.stringify(toKeyValues(data)));
    expect(fromKeyValues(kv)).toEqual(data);
  });

  it("dumpRaw returns whatever is stored, unvalidated", () => {
    const { repo: r, store } = repo();
    r.save(onboarded());
    (store as MemoryStore).map.set(STORAGE_KEYS.entries, "{broken");
    expect(r.dumpRaw()[STORAGE_KEYS.entries]).toBe("{broken");
  });
});

describe("migrations", () => {
  it("applies steps in order and reports them", () => {
    const steps = { 1: (d: Record<string, unknown>) => ({ ...d, a: 1 }), 2: (d: Record<string, unknown>) => ({ ...d, b: (d.a as number) + 1 }) };
    expect(migrate({ x: 0 }, 1, 3, steps)).toEqual({ ok: true, data: { x: 0, a: 1, b: 2 }, applied: [1, 2] });
  });
  it("does nothing when already current", () => expect(migrate({ x: 0 }, 1, 1, {})).toEqual({ ok: true, data: { x: 0 }, applied: [] }));
  it("reports a missing step instead of guessing", () => expect(migrate({}, 1, 3, { 1: (d) => d })).toEqual({ ok: false, code: "missing-step", atVersion: 2 }));
  it("reports a throwing step and never mutates the input", () => {
    const input = { keep: true };
    expect(migrate(input, 1, 2, { 1: () => { throw new Error("boom"); } })).toEqual({ ok: false, code: "step-failed", atVersion: 1 });
    const steps = { 1: (d: Record<string, unknown>) => { d.keep = false; return d; } };
    migrate(input, 1, 2, steps);
    expect(input).toEqual({ keep: true });
  });
  it("checkVersion", () => {
    expect(checkVersion(CURRENT_SCHEMA_VERSION)).toEqual({ kind: "current" });
    expect(checkVersion(CURRENT_SCHEMA_VERSION + 3)).toEqual({ kind: "newer", found: CURRENT_SCHEMA_VERSION + 3 });
    for (const v of [0, -1, 1.5, "1", null, undefined, NaN]) expect(checkVersion(v)).toEqual({ kind: "invalid" });
  });
});
