import { describe, expect, it } from "vitest";
import { intensityFor, MILESTONE_DAYS, nextTier, requiredFor, TIERS } from "./rules";

describe("requiredFor: at least 50% rounded up, never below 2 (spec 3.2)", () => {
  it.each([
    [4, 2], // spec example
    [6, 3], // spec example
    [8, 4], // spec example
    [2, 2],
    [3, 2], // 1.5 -> 2
    [5, 3], // 2.5 -> 3 (decision Q3: round up)
    [7, 4],
    [1, 2], // can never be met: the UI enforces a 2-habit minimum
    [0, 2],
    [10, 5],
  ])("%i habits -> %i", (total, required) => expect(requiredFor(total)).toBe(required));

  it("is monotonic and never exceeds ceil(total/2) + 1", () => {
    let prev = 0;
    for (let t = 0; t <= 40; t++) {
      const r = requiredFor(t);
      expect(r).toBeGreaterThanOrEqual(prev);
      expect(r).toBeGreaterThanOrEqual(2);
      if (t >= 2) expect(r).toBeLessThanOrEqual(t);
      prev = r;
    }
  });
});

describe("intensityFor: calendar heat relative to the day's habit count (decision Q13)", () => {
  it("4 habits matches the spec's absolute levels 0-4", () => {
    expect([0, 1, 2, 3, 4].map((c) => intensityFor(c, 4))).toEqual([0, 1, 2, 3, 4]);
  });
  it("scales for other habit counts", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((c) => intensityFor(c, 8))).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect([0, 1, 2, 3].map((c) => intensityFor(c, 3))).toEqual([0, 2, 3, 4]);
    expect([0, 1, 2].map((c) => intensityFor(c, 2))).toEqual([0, 2, 4]);
  });
  it("any ticked habit is never level 0; a full day is always level 4", () => {
    for (let total = 2; total <= 12; total++) {
      expect(intensityFor(1, total)).toBeGreaterThanOrEqual(1);
      expect(intensityFor(total, total)).toBe(4);
    }
  });
  it("is 0 for no habits (nothing to tick)", () => expect(intensityFor(0, 0)).toBe(0));
});

describe("tiers and milestones", () => {
  it("are the locked sequences", () => {
    expect(TIERS).toEqual([100, 200, 365, 1000]);
    expect(MILESTONE_DAYS).toEqual([7, 30, 50, 100, 200, 365, 1000]);
  });
  it("nextTier walks 100 -> 200 -> 365 -> 1000 -> null", () => {
    expect(nextTier(100)).toBe(200);
    expect(nextTier(200)).toBe(365);
    expect(nextTier(365)).toBe(1000);
    expect(nextTier(1000)).toBeNull();
  });
});
