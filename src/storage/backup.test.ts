/* eslint-disable @typescript-eslint/no-explicit-any -- tests poke at untyped JSON on purpose */
import { describe, expect, it } from "vitest";
import { addDays } from "@/domain/dates";
import { evaluate } from "@/domain/evaluate";
import { applyBackup, BACKUP_FORMAT, createBackup, createRawDump, inspectBackup, resetAllData, summarize, undoLastRestore, type BackupFile } from "./backup";
import { STORAGE_KEYS } from "./keys";
import { removeHabit, schedulePause, toEngineInput, restoreStreak } from "./mutations";
import { AppRepository, MemoryStore } from "./repository";
import { CURRENT_SCHEMA_VERSION, emptyAppData, type AppData } from "./schema";
import { canonicalJson, sha256Hex } from "./sha256";
import { D0, day, FlakyStore, must, onboarded, repo, tickDay, withRun } from "./test-support";

const TODAY = day(40);
const life = (): AppData => withRun(onboarded(), 40, 3); // 40 good days, today (day 40) still open

const exportJson = (data: AppData, today = TODAY) =>
  createBackup(data, { now: new Date(`${today}T08:00:00Z`), today, appVersion: "0.1.0", timeZone: "Asia/Calcutta" });

const edit = (json: string, fn: (f: Record<string, any>) => void) => {
  const f = JSON.parse(json);
  fn(f);
  return JSON.stringify(f);
};

const inspect = (text: string, current: AppData | null = null, today = TODAY) => inspectBackup(text, { today, current });
const okOf = (text: string, current: AppData | null = null, today = TODAY) => {
  const r = inspect(text, current, today);
  if (!r.ok) throw new Error(`expected ok: ${JSON.stringify(r.errors)}`);
  return r;
};
const codes = (r: { warnings: { code: string }[] }) => r.warnings.map((w) => w.code);

describe("createBackup", () => {
  it("writes a self-describing file", () => {
    const { file, filename, json } = exportJson(life());
    expect(file).toMatchObject({ format: BACKUP_FORMAT, app: "Iron Mind", schemaVersion: CURRENT_SCHEMA_VERSION, exportedOn: TODAY, appVersion: "0.1.0", timeZone: "Asia/Calcutta" });
    expect(file.exportedAt).toBe(`${TODAY}T08:00:00.000Z`);
    expect(file.checksum).toEqual({ algorithm: "SHA-256", value: sha256Hex(canonicalJson(life())) });
    expect(filename).toBe(`iron-mind-backup-${TODAY}.json`);
    expect(JSON.parse(json)).toEqual(file);
  });

  it("the summary is derived by the rules engine", () => {
    const s = exportJson(life()).file.summary;
    expect(s).toMatchObject({ userName: "Asha", startDate: D0, habitsTotal: 4, habitsActive: 4, entries: 40, currentStreak: 40, bestStreak: 40, totalCompletedDays: 40, milestones: [7, 30], activeChallenge: 100 });
    expect(s.firstEntry).toBe(D0);
    expect(s.lastEntry).toBe(day(39));
  });

  it("an empty app still exports a valid, restorable-in-principle file", () => {
    const { file } = exportJson(emptyAppData());
    expect(file.summary).toMatchObject({ userName: null, currentStreak: 0, habitsTotal: 0 });
  });
});

describe("inspectBackup: a good file", () => {
  it("round-trips: preview matches, no warnings", () => {
    const data = life();
    const r = okOf(exportJson(data).json);
    expect(r.data).toEqual(data);
    expect(r.warnings).toEqual([]);
    expect(r.upgradedFrom).toBeNull();
    expect(r.preview).toMatchObject({
      userName: "Asha",
      startDate: D0,
      counts: { entries: 40, pauses: 0, restores: 0, challengeStarts: 1 },
      now: { current: 40, best: 40, completedDays: 40, milestones: [7, 30], activeChallenge: 100, challengeProgress: 40 },
      staleDays: 0,
      asOfExport: null,
      replaces: null,
    });
    expect(r.preview.habits.map((h) => h.status)).toEqual(["active", "active", "active", "active"]);
  });

  it("shows what it would replace on a device that already has data", () => {
    const current = withRun(onboarded(), 5);
    const r = okOf(exportJson(life()).json, current);
    // evaluated as of TODAY (day 40): a 5-day run from day 0 has long since broken, best is kept
    expect(r.preview.replaces).toMatchObject({ userName: "Asha", entries: 5, current: 0, best: 5 });
  });

  it("habit status in the preview: starting / ending tomorrow, removed", () => {
    let d = life();
    d = must(removeHabit(d, "tech-news", TODAY)).data; // ends tomorrow
    d = { ...d, habits: [...d.habits, { id: "reading", name: "Reading", icon: "book-open", isDefault: false, createdOn: addDays(TODAY, 1) }, { id: "old", name: "Old", icon: "target", isDefault: false, createdOn: D0, archivedOn: day(20) }] };
    const r = okOf(exportJson(d).json);
    expect(Object.fromEntries(r.preview.habits.map((h) => [h.name, h.status]))).toMatchObject({ "Tech News": "ending-tomorrow", Reading: "starts-tomorrow", Old: "removed", DSA: "active" });
  });

  it("an old backup warns, and shows the streak as exported vs. as it will read today", () => {
    const old = exportJson(life()).json; // exported TODAY (day 40)
    const r = okOf(old, null, day(45)); // restored 5 days later with no progress since
    expect(codes(r)).toContain("stale-backup");
    expect(r.preview.staleDays).toBe(5);
    expect(r.preview.asOfExport).toEqual({ current: 40, best: 40 });
    expect(r.preview.now.current).toBe(0);
    expect(r.preview.now.best).toBe(40);
  });
});

describe("inspectBackup: files that must be rejected (nothing is ever applied)", () => {
  const good = () => exportJson(life()).json;
  const errorOf = (text: string, current: AppData | null = null) => {
    const r = inspect(text, current);
    if (r.ok) throw new Error("expected rejection");
    return r.errors[0];
  };

  it("not JSON", () => expect(errorOf("hello")).toMatchObject({ code: "not-json" }));
  it("JSON but not an object / not ours", () => {
    expect(errorOf("[1,2]")).toMatchObject({ code: "not-iron-mind" });
    expect(errorOf("null")).toMatchObject({ code: "not-iron-mind" });
    expect(errorOf(JSON.stringify({ hello: "world" }))).toMatchObject({ code: "not-iron-mind" });
    expect(errorOf(edit(good(), (f) => (f.format = "something-else")))).toMatchObject({ code: "not-iron-mind" });
    expect(errorOf(edit(good(), (f) => (f.data = "x")))).toMatchObject({ code: "not-iron-mind" });
  });
  it("too large", () => expect(errorOf(" ".repeat(9 * 1024 * 1024))).toMatchObject({ code: "too-large" }));
  it("a newer app version", () => {
    const e = errorOf(edit(good(), (f) => (f.schemaVersion = CURRENT_SCHEMA_VERSION + 1)));
    expect(e.code).toBe("version-newer");
    expect(e.message).toContain("Update the app");
  });
  it("missing or invalid version", () => {
    for (const v of [undefined, 0, "1", 1.5, null]) expect(errorOf(edit(good(), (f) => (f.schemaVersion = v)))).toMatchObject({ code: "version-missing" });
  });
  it("damaged data: readable issue paths, nothing leaks through", () => {
    const text = edit(good(), (f) => {
      f.data.habits[0].icon = "bogus";
      f.data.entries[3].date = "2026-02-30";
      f.data.user.name = "";
    });
    const r = inspect(text);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0].code).toBe("invalid-data");
      expect(r.errors[0].issues?.map((i) => i.path)).toEqual(expect.arrayContaining(["user.name", "habits[0].icon", "entries[3].date"]));
    }
  });
  it("a backup with no profile", () => expect(errorOf(JSON.stringify({ ...JSON.parse(exportJson(emptyAppData()).json) }))).toMatchObject({ code: "no-profile" }));
  it("fewer than 2 active habits (confirmed rule 4)", () => {
    const text = edit(good(), (f) => {
      f.data.habits = f.data.habits.slice(0, 1);
      f.data.entries = [];
    });
    expect(errorOf(text)).toMatchObject({ code: "habits-below-minimum" });
    const ended = edit(good(), (f) => {
      f.data.habits = f.data.habits.map((h: any, i: number) => (i < 3 ? { ...h, archivedOn: day(30) } : h));
    });
    expect(errorOf(ended)).toMatchObject({ code: "habits-below-minimum" });
  });
  it("oversized arrays are rejected by the sanity limits", () => {
    const text = edit(good(), (f) => (f.data.habits = Array.from({ length: 101 }, (_, i) => ({ ...f.data.habits[0], id: `h${i}` }))));
    expect(errorOf(text)).toMatchObject({ code: "invalid-data" });
  });
  it("rejection leaves no side effects (inspection is pure)", () => {
    const { store, repo: r } = repo();
    r.save(life());
    const before = canonicalJson([...(store as MemoryStore).map]);
    inspect("garbage");
    inspect(edit(good(), (f) => (f.data.user = null)));
    expect(canonicalJson([...(store as MemoryStore).map])).toBe(before);
  });
});

describe("inspectBackup: warnings (edited or inconsistent, but restorable)", () => {
  const good = () => exportJson(life()).json;

  it("changed after export -> checksum mismatch", () => {
    const r = okOf(edit(good(), (f) => (f.data.user.name = "Someone Else")));
    expect(codes(r)).toContain("checksum-mismatch");
    expect(r.preview.userName).toBe("Someone Else");
  });
  it("no checksum -> says it can't verify", () => expect(codes(okOf(edit(good(), (f) => delete f.checksum)))).toContain("checksum-missing"));
  it("ticks for unknown habits are counted and ignored", () => {
    const r = okOf(edit(good(), (f) => f.data.entries[0].completedHabitIds.push("ghost", "ghost2")));
    expect(r.warnings.find((w) => w.code === "unknown-habit-ticks")?.message).toContain("2 completed-habit records");
  });
  it("future entries, forged restores and pauses are reported", () => {
    const text = edit(good(), (f) => {
      f.data.entries.push({ date: day(60), completedHabitIds: ["dsa"] });
      f.data.restores.push({ missedDate: day(5), usedOn: day(30), reason: "Travel", compensation: { dueDate: day(33) } });
      f.data.pauses.push({ date: day(20), createdOn: day(10), reason: "Travel" });
    });
    const r = okOf(text);
    expect(codes(r)).toEqual(expect.arrayContaining(["future-entries", "ignored-restores", "ignored-pauses"]));
    // and the engine really ignores them
    expect(r.preview.now.current).toBe(40);
  });
  it("a summary that disagrees with the data warns, and the data wins", () => {
    const r = okOf(edit(good(), (f) => (f.summary.currentStreak = 999)));
    expect(codes(r)).toContain("summary-mismatch");
    expect(r.preview.now.current).toBe(40);
  });
  it("an export date in the future", () => expect(codes(okOf(edit(good(), (f) => (f.exportedOn = day(80)))))).toContain("exported-in-future"));
  it("past days that had fewer than 2 habits", () => {
    const text = edit(good(), (f) => {
      f.data.habits = f.data.habits.map((h: any, i: number) => (i === 0 ? h : { ...h, createdOn: day(3) }));
    });
    expect(codes(okOf(text))).toContain("days-below-minimum");
  });
});

describe("applyBackup", () => {
  it("replaces the device data, verifies, and leaves an undo snapshot", () => {
    const { repo: r } = repo();
    const original = withRun(onboarded(), 5);
    r.save(original);
    const insp = okOf(exportJson(life()).json, original);
    expect(applyBackup(r, insp)).toEqual({ ok: true, undoAvailable: true });
    const loaded = r.load();
    expect(loaded.status === "ok" && loaded.data).toEqual(life());
    expect(r.readRollback()).toMatchObject({ reason: "import", data: original });
  });

  it("works on a fresh install (undo returns to the empty state)", () => {
    const { repo: r } = repo();
    const insp = okOf(exportJson(life()).json);
    expect(applyBackup(r, insp)).toEqual({ ok: true, undoAvailable: true });
    const undone = undoLastRestore(r);
    expect(undone).toMatchObject({ ok: true });
    expect(r.load().status).toBe("ok");
    const after = r.load();
    expect(after.status === "ok" && after.data.user).toBeNull();
  });

  it("undo puts the previous data back exactly, then the snapshot is gone", () => {
    const { repo: r } = repo();
    const original = withRun(onboarded(), 5);
    r.save(original);
    applyBackup(r, okOf(exportJson(life()).json, original));
    const undone = undoLastRestore(r);
    expect(undone).toMatchObject({ ok: true, data: original });
    const loaded = r.load();
    expect(loaded.status === "ok" && loaded.data).toEqual(original);
    expect(undoLastRestore(r)).toMatchObject({ ok: false, code: "nothing-to-undo" });
  });

  it("if the undo snapshot can't be written, nothing is changed", () => {
    const store = new FlakyStore();
    const r = new AppRepository(store, () => new Date("2026-02-01T00:00:00Z"));
    const original = withRun(onboarded(), 5);
    r.save(original);
    const insp = okOf(exportJson(life()).json, original);
    store.failAt = store.writes + 1; // the snapshot write
    expect(applyBackup(r, insp)).toMatchObject({ ok: false, code: "snapshot-failed", restoredPrevious: true });
    const loaded = r.load();
    expect(loaded.status === "ok" && loaded.data).toEqual(original);
  });

  it("if saving fails half-way (storage full), the previous data is intact", () => {
    const store = new FlakyStore();
    const r = new AppRepository(store, () => new Date("2026-02-01T00:00:00Z"));
    const original = withRun(onboarded(), 5);
    r.save(original);
    const insp = okOf(exportJson(life()).json, original);
    store.failAt = store.writes + 3; // snapshot ok, then fail on the 2nd data write
    expect(applyBackup(r, insp)).toMatchObject({ ok: false, code: "write-failed", restoredPrevious: true });
    const loaded = r.load();
    expect(loaded.status === "ok" && loaded.data).toEqual(original);
  });

  it("if the read-back doesn't match, the previous data is restored", () => {
    // A store that silently drops writes to one key simulates a broken/blocked write.
    class LossyStore extends MemoryStore {
      lossy = false;
      override setItem(k: string, v: string) {
        if (this.lossy && k === STORAGE_KEYS.entries) return;
        super.setItem(k, v);
      }
    }
    const store = new LossyStore();
    const r = new AppRepository(store);
    const original = withRun(onboarded(), 5);
    r.save(original);
    const insp = okOf(exportJson(life()).json, original);
    store.lossy = true;
    const res = applyBackup(r, insp);
    store.lossy = false;
    expect(res).toMatchObject({ ok: false, code: "verify-failed" });
    const loaded = r.load();
    expect(loaded.status === "ok" && loaded.data).toEqual(original);
  });

  it("refuses to overwrite unreadable data unless the user confirms", () => {
    const { repo: r, store } = repo();
    r.save(onboarded());
    (store as MemoryStore).map.set(STORAGE_KEYS.entries, "{broken");
    const insp = okOf(exportJson(life()).json);
    expect(applyBackup(r, insp)).toMatchObject({ ok: false, code: "current-data-unreadable" });
    expect((store as MemoryStore).map.get(STORAGE_KEYS.entries)).toBe("{broken");
    expect(applyBackup(r, insp, { overwriteUnreadable: true })).toEqual({ ok: true, undoAvailable: false });
    const loaded = r.load();
    expect(loaded.status === "ok" && loaded.data).toEqual(life());
  });

  it("no storage -> a clear failure", () => {
    expect(applyBackup(new AppRepository(null), okOf(exportJson(life()).json))).toMatchObject({ ok: false, code: "storage-unavailable" });
  });

  it("a stale restore: streak is recomputed by today's date, not trusted from the file", () => {
    const { repo: r } = repo();
    const insp = okOf(exportJson(life()).json, null, day(47));
    applyBackup(r, insp);
    const loaded = r.load();
    expect(loaded.status).toBe("ok");
    if (loaded.status === "ok") {
      const ev = evaluate(toEngineInput(loaded.data)!, day(47));
      expect(ev.streak.current).toBe(0);
      expect(ev.streak.best).toBe(40);
    }
  });

  it("keeps the monthly quotas: a restore already used this month stays used after import", () => {
    let d = withRun(onboarded(), 10, 3);
    d = must(restoreStreak(d, "Illness", day(11))).data;
    d = must(schedulePause(d, "Travel", day(11))).data;
    const { repo: r } = repo();
    applyBackup(r, okOf(exportJson(d, day(11)).json, null, day(11)));
    const loaded = r.load();
    expect(loaded.status === "ok" && loaded.data.restores).toHaveLength(1);
    expect(loaded.status === "ok" && loaded.data.pauses).toHaveLength(1);
  });
});

describe("resetAllData", () => {
  it("erases everything but leaves an undo by default", () => {
    const { repo: r, store } = repo();
    const original = life();
    r.save(original);
    expect(resetAllData(r)).toEqual({ ok: true, undoAvailable: true });
    expect(r.load().status).toBe("empty");
    expect([...(store as MemoryStore).map.keys()]).toEqual([STORAGE_KEYS.rollback]);
    expect(undoLastRestore(r)).toMatchObject({ ok: true, data: original });
  });
  it("can erase completely (no undo)", () => {
    const { repo: r, store } = repo();
    r.save(life());
    expect(resetAllData(r, { keepUndo: false })).toEqual({ ok: true, undoAvailable: false });
    expect((store as MemoryStore).map.size).toBe(0);
  });
  it("aborts if the undo copy can't be made", () => {
    const store = new FlakyStore();
    const r = new AppRepository(store);
    r.save(life());
    store.failAt = store.writes + 1;
    expect(resetAllData(r)).toMatchObject({ ok: false });
    expect(r.load().status).toBe("ok");
  });
});

describe("createRawDump", () => {
  it("exports whatever is stored, even when it is corrupt", () => {
    const { repo: r, store } = repo();
    r.save(onboarded());
    (store as MemoryStore).map.set(STORAGE_KEYS.entries, "{broken");
    const dump = createRawDump(r, new Date("2026-02-01T10:00:00Z"));
    expect(dump.filename).toMatch(/^iron-mind-raw-data-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(dump.json).keys[STORAGE_KEYS.entries]).toBe("{broken");
    // and it is not mistaken for a restorable backup
    expect(inspect(dump.json).ok).toBe(false);
  });
});

describe("security and robustness", () => {
  it("__proto__ / constructor keys in the file don't pollute anything", () => {
    const text = exportJson(life()).json.replace('"data": {', '"data": {\n "__proto__": {"polluted": true},\n "constructor": {"prototype": {"polluted": true}},');
    const r = inspect(text);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    if (r.ok) expect(r.data).toEqual(life());
  });
  it("markup in names stays plain text data (React escapes on render)", () => {
    const text = edit(exportJson(life()).json, (f) => (f.data.user.name = "<img src=x onerror=alert(1)>"));
    const r = okOf(text);
    expect(r.preview.userName).toBe("<img src=x onerror=alert(1)>");
  });
  it("fuzz: damaged copies of a good backup never throw, and never both pass and differ silently", () => {
    const good = exportJson(life()).json;
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 300; i++) {
      let t = good;
      for (let k = 0; k < 1 + Math.floor(rnd() * 4); k++) {
        const pos = Math.floor(rnd() * t.length);
        const mode = Math.floor(rnd() * 3);
        t = mode === 0 ? t.slice(0, pos) + t.slice(pos + 1 + Math.floor(rnd() * 5)) : mode === 1 ? t.slice(0, pos) + String.fromCharCode(32 + Math.floor(rnd() * 90)) + t.slice(pos) : t.slice(0, pos);
      }
      const r = inspect(t);
      if (r.ok) {
        // anything accepted is structurally valid and, if it differs from the original, was flagged
        expect(r.data.user).not.toBeNull();
        if (canonicalJson(r.data) !== canonicalJson(life())) expect(codes(r)).toContain("checksum-mismatch");
      }
    }
  });
});

describe("summarize", () => {
  it("is consistent with the engine", () => {
    const d = life();
    const ev = evaluate(toEngineInput(d)!, TODAY);
    expect(summarize(d, TODAY)).toMatchObject({ currentStreak: ev.streak.current, bestStreak: ev.streak.best, totalCompletedDays: ev.totals.completedDays });
  });
  it("tickDay is available for sanity", () => expect(tickDay(onboarded(), 0, 2).entries).toHaveLength(1));
});

export type { BackupFile };
