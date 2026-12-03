/**
 * Independent oracle + seeded random property tests.
 *
 * The oracle below restates the rules in a deliberately DIFFERENT shape from evaluate():
 * instead of a single stateful pass, it builds a per-day verdict list, removes neutral days
 * (paused / restored), and reads the streak off the trailing run. If the two ever disagree
 * on a random log, one of them is wrong, and the failing seed is printed.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { addDays, compareDates, diffDays, eachDay, monthOf, type DateKey } from "./dates";
import { evaluate } from "./evaluate";
import { MILESTONE_DAYS, requiredFor, TIERS } from "./rules";
import { d, deepFreeze, START } from "./test-support";
import type { ChallengeStart, DailyEntry, EngineInput, Habit, Pause, Restore } from "./types";

// ---------------------------------------------------------------- seeded randomness
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Case {
  input: EngineInput;
  today: DateKey;
}

const IDS = ["a", "b", "c", "d", "e", "f", "g", "h"];

/** A random but RULE-VALID log (valid pauses/restores), possibly with noise entries. */
function generate(seed: number): Case {
  const rnd = mulberry32(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
  const length = int(1, 160);
  const today = d(length - 1);

  const habitCount = int(2, 8);
  const habits: Habit[] = IDS.slice(0, habitCount).map((id, i) => {
    const h: Habit = { id, createdOn: i < 2 ? START : d(int(0, length)) };
    if (i >= 2 && rnd() < 0.25) h.archivedOn = addDays(h.createdOn, int(1, 60));
    return h;
  });

  // Habit streakiness: a "good" probability per phase so long runs actually occur.
  let p = 0.85;
  const entries: DailyEntry[] = [];
  for (let i = 0; i < length; i++) {
    if (i % 17 === 0) p = [0.97, 0.9, 0.7, 0.4][int(0, 3)];
    if (rnd() > 0.04) {
      const ticks = IDS.filter((_, j) => j < habitCount + 1 && rnd() < p); // +1: an id that may be inactive
      entries.push({ date: d(i), completedHabitIds: ticks });
    }
  }
  if (rnd() < 0.3) entries.push({ date: d(int(0, length - 1)), completedHabitIds: [IDS[0]] }); // duplicate day -> merged

  // One valid pause per creation month, date = createdOn + 1 (may be tomorrow).
  const pauses: Pause[] = [];
  const pauseMonths = new Set<string>();
  for (let n = int(0, 4); n > 0; n--) {
    const createdOn = d(int(0, length - 1));
    if (pauseMonths.has(monthOf(createdOn))) continue;
    pauseMonths.add(monthOf(createdOn));
    pauses.push({ date: addDays(createdOn, 1), createdOn, reason: "Travel" });
  }

  // One restore per month of usedOn, usedOn = missed + 1 <= today.
  const restores: Restore[] = [];
  const restoreMonths = new Set<string>();
  for (let n = int(0, 4); n > 0; n--) {
    const missed = d(int(0, Math.max(0, length - 2)));
    const usedOn = addDays(missed, 1);
    if (compareDates(usedOn, today) > 0 || restoreMonths.has(monthOf(usedOn))) continue;
    restoreMonths.add(monthOf(usedOn));
    restores.push({ missedDate: missed, usedOn, reason: "Illness", compensation: { dueDate: addDays(usedOn, 3) } });
  }

  const challengeStarts: ChallengeStart[] = [];
  for (let n = int(0, 3); n > 0; n--) challengeStarts.push({ tier: TIERS[int(0, 3)], startedOn: d(int(0, length - 1)) });

  return { input: { startDate: START, habits, entries, pauses, restores, challengeStarts }, today };
}

// ---------------------------------------------------------------- the oracle
type Verdict = "ok" | "miss" | "neutral";

function oracle({ input, today }: Case) {
  const paused = new Set(input.pauses.map((p) => p.date));
  const restored = new Set(input.restores.map((r) => r.missedDate));
  const days = eachDay(input.startDate, today);

  const verdicts = new Map<DateKey, Verdict>();
  for (const day of days) {
    const active = input.habits.filter(
      (h) => h.createdOn <= day && (h.archivedOn === undefined || day < h.archivedOn),
    ).map((h) => h.id);
    const ticked = new Set(input.entries.filter((e) => e.date === day).flatMap((e) => e.completedHabitIds));
    const done = active.filter((id) => ticked.has(id)).length;
    const ok = done >= requiredFor(active.length);
    verdicts.set(day, paused.has(day) ? "neutral" : ok ? "ok" : restored.has(day) ? "neutral" : "miss");
  }

  const yesterday = addDays(today, -1);
  const restoreFree = !input.restores.some((r) => monthOf(r.usedOn) === monthOf(today));
  const runOf = (list: Verdict[]) => {
    let n = 0;
    for (let i = list.length - 1; i >= 0 && list[i] === "ok"; i--) n++;
    return n;
  };
  const compress = (upTo: DateKey) =>
    days.filter((x) => compareDates(x, upTo) <= 0 && verdicts.get(x) !== "neutral").map((x) => verdicts.get(x) as Verdict);

  // Current streak
  let streak: number;
  let atRisk = false;
  const yVerdict = verdicts.get(yesterday);
  const beforeYesterday = compareDates(yesterday, input.startDate) >= 0 ? runOf(compress(addDays(yesterday, -1))) : 0;
  if (yVerdict === "miss" && beforeYesterday > 0 && restoreFree) {
    streak = beforeYesterday; // held; today's success (if any) is parked
    atRisk = true;
  } else {
    const list = compress(today);
    // today "open" is not a miss: drop it
    if (verdicts.get(today) === "miss") list.pop();
    streak = runOf(list);
  }

  // Best = longest run in the compressed sequence (a parked today is not counted)
  const seq = compress(today);
  if (atRisk && verdicts.get(today) === "ok") seq.pop();
  if (!atRisk && verdicts.get(today) === "miss") seq.pop();
  let best = 0;
  let run = 0;
  for (const v of seq) {
    run = v === "ok" ? run + 1 : 0;
    best = Math.max(best, run);
  }

  const completedDays = days.filter((x) => verdicts.get(x) === "ok").length;
  return { streak, best, completedDays, atRisk };
}

// ---------------------------------------------------------------- properties
const SEEDS = Array.from({ length: 400 }, (_, i) => 1000 + i);

describe("independent oracle agrees with evaluate() on 400 random valid logs", () => {
  it("current streak, best streak, completed days, at-risk flag", () => {
    for (const seed of SEEDS) {
      const c = generate(seed);
      const ev = evaluate(c.input, c.today);
      const o = oracle(c);
      const ctx = `seed ${seed}`;
      expect({ ctx, ...{ cur: ev.streak.current, best: ev.streak.best } }).toEqual({ ctx, cur: o.streak, best: o.best });
      // completedDays also counts today's parked success: only equal when not at risk
      if (!o.atRisk) expect({ ctx, n: ev.totals.completedDays }).toEqual({ ctx, n: o.completedDays });
      expect({ ctx, atRisk: ev.recovery?.canRestore === true }).toEqual({ ctx, atRisk: o.atRisk });
    }
  });

  it("the random generator really exercises streaks, breaks, restores and pauses", () => {
    let withLongStreak = 0;
    let withBreak = 0;
    let atRisk = 0;
    let paused = 0;
    for (const seed of SEEDS) {
      const c = generate(seed);
      const ev = evaluate(c.input, c.today);
      if (ev.streak.best >= 30) withLongStreak++;
      if (ev.breaks.length) withBreak++;
      if (ev.recovery?.canRestore) atRisk++;
      if (ev.days.some((x) => x.status === "paused")) paused++;
    }
    expect(withLongStreak).toBeGreaterThan(40);
    expect(withBreak).toBeGreaterThan(100);
    expect(atRisk).toBeGreaterThan(5);
    expect(paused).toBeGreaterThan(40);
  });
});

describe("structural invariants on random logs", () => {
  it("hold for every seed", () => {
    for (const seed of SEEDS) {
      const { input, today } = generate(seed);
      const ev = evaluate(input, today);
      const ctx = `seed ${seed}`;

      expect(ev.streak.best, ctx).toBeGreaterThanOrEqual(ev.streak.current);
      expect(ev.streak.best, ctx).toBeLessThanOrEqual(ev.totals.completedDays);
      expect(ev.totals.perfectDays, ctx).toBeLessThanOrEqual(ev.totals.completedDays);
      expect(ev.days.length, ctx).toBe(diffDays(today, START) + 1);

      // milestones: earned exactly when the best streak got there, each once, in order
      expect(ev.milestones.map((m) => m.day), ctx).toEqual(MILESTONE_DAYS.filter((m) => ev.streak.best >= m));
      expect([...ev.milestones.map((m) => m.day), ...ev.nextMilestones].sort((a, b) => a - b), ctx).toEqual([...MILESTONE_DAYS]);

      // every level is 0..4; success days are never level 0 (they ticked >= 2 habits)
      for (const day of ev.days) {
        expect(day.level, ctx).toBeGreaterThanOrEqual(0);
        expect(day.level, ctx).toBeLessThanOrEqual(4);
        if (day.status === "success") expect(day.level, ctx).toBeGreaterThanOrEqual(1);
      }

      // challenge: while active, progress IS the streak and is below the tier length
      const ch = ev.challenge;
      if (ch.activeTier !== null) {
        expect(ch.progress, ctx).toBe(ev.streak.current);
        expect(ch.progress as number, ctx).toBeLessThan(ch.activeTier);
        expect(ch.length, ctx).toBe(ch.activeTier);
      } else {
        expect(ch.progress, ctx).toBeNull();
      }
      // completed tiers: strictly increasing, in order, none repeated, each needed that long a streak
      const tiers = ch.completed.map((x) => x.tier);
      expect(tiers, ctx).toEqual(TIERS.slice(0, tiers.length));
      if (tiers.length) expect(ev.streak.best, ctx).toBeGreaterThanOrEqual(tiers[tiers.length - 1]);
    }
  });

  it("evaluate() ignores future entries: a log cut at `t` gives the same result as the full log at `t`", () => {
    for (const seed of SEEDS.slice(0, 150)) {
      const { input, today } = generate(seed);
      const cutIndex = Math.max(0, Math.floor(diffDays(today, START) / 2));
      const t = d(cutIndex);
      const cutInput: EngineInput = {
        ...input,
        entries: input.entries.filter((e) => compareDates(e.date, t) <= 0),
        pauses: input.pauses.filter((p) => compareDates(p.createdOn, t) <= 0),
        restores: input.restores.filter((r) => compareDates(r.usedOn, t) <= 0),
        challengeStarts: input.challengeStarts.filter((s) => compareDates(s.startedOn, t) <= 0),
      };
      const full = evaluate(input, t);
      const cut = evaluate(cutInput, t);
      expect({ seed, streak: full.streak, days: full.days, challenge: full.challenge }).toEqual({
        seed,
        streak: cut.streak,
        days: cut.days,
        challenge: cut.challenge,
      });
    }
  });

  it("past days never change when time moves forward (except yesterday's grace state)", () => {
    for (const seed of SEEDS.slice(0, 150)) {
      const { input, today } = generate(seed);
      const t = d(Math.max(2, Math.floor(diffDays(today, START) / 2)));
      const earlier = evaluate(input, t).days;
      const later = evaluate(input, today).days;
      // days up to t-2 are final at time t; they must read identically later
      for (let i = 0; i <= earlier.length - 3; i++) expect({ seed, i, ...later[i] }).toEqual({ seed, i, ...earlier[i] });
    }
  });

  it("does not mutate its input (deep-frozen) and is deterministic", () => {
    for (const seed of SEEDS.slice(0, 80)) {
      const { input, today } = generate(seed);
      const frozen = deepFreeze(structuredClone(input));
      const a = evaluate(frozen, today);
      const b = evaluate(frozen, today);
      expect(a).toEqual(b);
      expect(frozen).toEqual(input);
    }
  });

  it("tolerates corrupt data without throwing (fuzz): garbage in -> diagnostics, never a crash", () => {
    const rnd = mulberry32(99);
    const junk: unknown[] = [null, undefined, 7, "x", {}, [], "2026-13-40", { date: 5 }, { id: 1 }];
    for (let i = 0; i < 200; i++) {
      const { input, today } = generate(2000 + i);
      const pick = () => junk[Math.floor(rnd() * junk.length)];
      const dirty = {
        ...input,
        habits: [...input.habits, pick(), pick()],
        entries: [...input.entries, pick(), { date: pick(), completedHabitIds: pick() }],
        pauses: [...input.pauses, pick()],
        restores: [...input.restores, pick()],
        challengeStarts: [...input.challengeStarts, pick(), { tier: 55, startedOn: "2026-01-01" }],
      } as unknown as EngineInput;
      const ev = evaluate(dirty, today);
      const clean = evaluate(input, today);
      expect({ i, s: ev.streak.current, b: ev.streak.best }).toEqual({ i, s: clean.streak.current, b: clean.streak.best });
    }
  });
});

// ---------------------------------------------------------------- purity
describe("purity: the engine never reads the clock or randomness", () => {
  const dir = __dirname;
  const sources = readdirSync(dir).filter((f) => f.endsWith(".ts") && !/\.test\.ts$|^test-support\.ts$/.test(f));
  it("scans every non-test domain file", () => expect(sources.length).toBeGreaterThanOrEqual(7));
  it.each(sources)("%s has no Date.now / new Date() / Math.random / performance.now", (file) => {
    const code = readFileSync(join(dir, file), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/Date\.now\s*\(/);
    expect(code).not.toMatch(/Math\.random\s*\(/);
    expect(code).not.toMatch(/performance\.now\s*\(/);
    // `new Date(` with arguments is fine (pure); a bare `new Date()` reads the clock.
    expect(code).not.toMatch(/new Date\s*\(\s*\)/);
  });
});
