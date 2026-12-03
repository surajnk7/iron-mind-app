/**
 * "A life in the app": random users act for 120 days through the same mutation functions the UI
 * will call, with a save/load round-trip every day. After every operation the confirmed rules
 * must hold, and at the end a backup of the result must restore to exactly the same data.
 */
import { describe, expect, it } from "vitest";
import { evaluate } from "@/domain/evaluate";
import { activeOn } from "@/domain/habits";
import { addDays, type DateKey } from "@/domain/dates";
import { applyBackup, createBackup, inspectBackup } from "./backup";
import {
  addHabit,
  completeOnboarding,
  completeWeekendCompensation,
  removeHabit,
  schedulePause,
  startChallenge,
  toEngineInput,
  toggleHabit,
  restoreStreak,
} from "./mutations";
import { appDataSchema, DEFAULT_HABITS, HABIT_ICONS, type AppData } from "./schema";
import { canonicalJson } from "./sha256";
import { D0, day, repo } from "./test-support";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAYS = 120;

function simulate(seed: number) {
  const r = rng(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const { repo: repository } = repo();
  let data: AppData = repository.load().status === "empty" ? (repository.load() as { data: AppData }).data : (null as never);
  const stats = { adds: 0, removes: 0, refusedMin: 0, restores: 0, pauses: 0, compensations: 0, challenges: 0, pausedTickRefusals: 0, tier2: 0 };

  const check = (today: DateKey, label: string) => {
    expect(appDataSchema.safeParse(data).success, `${label}: schema`).toBe(true);
    if (!data.user) return;
    expect(activeOn(data.habits, today).length, `${label}: today >= 2 habits`).toBeGreaterThanOrEqual(2);
    expect(activeOn(data.habits, addDays(today, 1)).length, `${label}: tomorrow >= 2 habits`).toBeGreaterThanOrEqual(2);
    const d = evaluate(toEngineInput(data)!, today).diagnostics;
    expect(d, `${label}: no ignored records`).toEqual({
      invalidEntryDates: 0, futureEntries: 0, beforeStartEntries: 0, ignoredHabits: 0, ignoredHabitIds: 0, ignoredRestores: 0, ignoredPauses: 0, daysBelowMinHabits: 0,
    });
  };

  let phase = 1;
  for (let i = 0; i < DAYS; i++) {
    const today = day(i);
    const engine = () => evaluate(toEngineInput(data)!, today);

    if (i === 0) {
      const n = int(2, 6);
      const names = [...DEFAULT_HABITS.map((h) => h.name), "Reading", "English"].slice(0, n);
      const res = completeOnboarding(data, { name: "Sim", habits: names.map((name, k) => ({ name, icon: HABIT_ICONS[k] })), startChallenge: r() < 0.8 }, today);
      if (!res.ok) throw new Error(`onboarding failed: ${res.code}`);
      data = res.data;
      check(today, `seed ${seed} day 0`);
    }

    // restore yesterday's miss, sometimes
    if (engine().recovery?.canRestore && r() < 0.7) {
      const res = restoreStreak(data, "Illness", today);
      expect(res.ok, `seed ${seed} day ${i}: restore offered but refused`).toBe(true);
      if (res.ok) {
        data = res.data;
        stats.restores++;
      }
    }
    // weekend compensation, sometimes
    for (const rec of data.restores) {
      if (!rec.compensation.completedOn && r() < 0.3) {
        const res = completeWeekendCompensation(data, rec.missedDate, today);
        if (res.ok) {
          data = res.data;
          stats.compensations++;
        }
      }
    }
    // start whatever challenge is offered, sometimes
    const offered = engine().challenge.offeredTier;
    if (offered && r() < 0.5) {
      const res = startChallenge(data, offered, today);
      expect(res.ok).toBe(true);
      if (res.ok) {
        data = res.data;
        stats.challenges++;
        if (offered === 200) stats.tier2++;
      }
    }
    // pause tomorrow, rarely
    if (r() < 0.04) {
      const res = schedulePause(data, "Travel", today);
      if (res.ok) {
        data = res.data;
        stats.pauses++;
      }
    }

    // tick: a random "quality" for the day
    // Disciplined users (every 3rd seed) mostly succeed, so 100-day completions and tier 2 actually occur.
    if (i % 20 === 0) phase = seed % 3 === 0 ? [0.95, 1, 1, 0.7][int(0, 3)] : [0, 0.3, 0.7, 1][int(0, 3)];
    const quality = phase;
    const paused = data.pauses.some((p) => p.date === today);
    for (const h of activeOn(data.habits, today)) {
      if (r() < quality || r() < 0.1) {
        const res = toggleHabit(data, h.id, today);
        if (paused) {
          expect(res, `seed ${seed} day ${i}: tick on paused day`).toEqual({ ok: false, code: "paused-today" });
          stats.pausedTickRefusals++;
        } else {
          expect(res.ok).toBe(true);
          if (res.ok) data = res.data;
        }
      }
    }
    // sometimes un-tick something (allowed until midnight)
    if (!paused && r() < 0.15) {
      const ticked = data.entries.find((e) => e.date === today)?.completedHabitIds ?? [];
      if (ticked.length) {
        const res = toggleHabit(data, ticked[0], today);
        if (res.ok) data = res.data;
      }
    }

    // habit changes MID-DAY, after progress: today must not change
    if (r() < 0.12) {
      const before = engine();
      const op = r() < 0.5 ? "add" : "remove";
      if (op === "add") {
        const res = addHabit(data, { name: `Habit ${i}`, icon: HABIT_ICONS[int(0, HABIT_ICONS.length - 1)] }, today);
        if (res.ok) {
          data = res.data;
          stats.adds++;
        }
      } else {
        const live = activeOn(data.habits, today);
        const res = removeHabit(data, live[int(0, live.length - 1)].id, today);
        if (res.ok) {
          data = res.data;
          stats.removes++;
        } else if (res.code === "min-habits") stats.refusedMin++;
      }
      const after = engine();
      expect(after.todayRecord, `seed ${seed} day ${i}: today frozen`).toEqual(before.todayRecord);
      expect(after.streak, `seed ${seed} day ${i}: streak frozen`).toEqual(before.streak);
      expect(after.challenge, `seed ${seed} day ${i}: challenge frozen`).toEqual(before.challenge);
    }

    check(today, `seed ${seed} day ${i}`);

    // persistence round-trip every day
    expect(repository.save(data)).toEqual({ ok: true });
    const loaded = repository.load();
    expect(loaded.status === "ok" && canonicalJson(loaded.data) === canonicalJson(data), `seed ${seed} day ${i}: save/load`).toBe(true);
  }
  return { data, stats, repository };
}

describe("simulated lives (45 seeds x 120 days)", () => {
  const SEEDS = Array.from({ length: 45 }, (_, i) => 500 + i);
  const totals = { adds: 0, removes: 0, refusedMin: 0, restores: 0, pauses: 0, compensations: 0, challenges: 0, pausedTickRefusals: 0, tier2: 0 };

  it("every rule holds after every operation, and persistence round-trips daily", () => {
    for (const seed of SEEDS) {
      const { stats } = simulate(seed);
      for (const k of Object.keys(totals) as (keyof typeof totals)[]) totals[k] += stats[k];
    }
    // the simulation really exercised the interesting paths
    expect(totals.adds).toBeGreaterThan(50);
    expect(totals.removes).toBeGreaterThan(30);
    expect(totals.refusedMin).toBeGreaterThan(0);
    expect(totals.restores).toBeGreaterThan(20);
    expect(totals.pauses).toBeGreaterThan(20);
    expect(totals.pausedTickRefusals).toBeGreaterThan(5);
    expect(totals.challenges).toBeGreaterThan(8);
    expect(totals.tier2).toBeGreaterThan(0);
  }, 120_000);

  it("a backup of the end state restores to exactly the same data, with no warnings", () => {
    for (const seed of SEEDS.slice(0, 24)) {
      const { data } = simulate(seed);
      const today = day(DAYS - 1);
      const { json } = createBackup(data, { now: new Date(`${today}T12:00:00Z`), today, appVersion: "t", timeZone: "UTC" });
      const insp = inspectBackup(json, { today, current: null });
      expect(insp.ok, `seed ${seed}`).toBe(true);
      if (!insp.ok) continue;
      expect(insp.warnings, `seed ${seed}`).toEqual([]);
      const { repo: fresh } = repo();
      expect(applyBackup(fresh, insp)).toMatchObject({ ok: true });
      const loaded = fresh.load();
      expect(loaded.status === "ok" && canonicalJson(loaded.data)).toBe(canonicalJson(data));
    }
  }, 120_000);
});

void D0;
