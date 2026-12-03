import { describe, expect, it } from "vitest";
import { arcPath, GAUGE, gaugeFraction, pointAt } from "./gauge-math";

describe("gauge math", () => {
  it("clamps and tolerates bad input", () => {
    expect(gaugeFraction(0, 100)).toBe(0);
    expect(gaugeFraction(50, 100)).toBe(0.5);
    expect(gaugeFraction(150, 100)).toBe(1);
    expect(gaugeFraction(-5, 100)).toBe(0);
    expect(gaugeFraction(5, 0)).toBe(0);
    expect(gaugeFraction(Number.NaN, 100)).toBe(0);
    expect(gaugeFraction(5, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("draws nothing for zero progress", () => {
    expect(arcPath(0)).toBe("");
    expect(arcPath(-1)).toBe("");
  });

  it("starts at the lower left and the full arch ends at the lower right", () => {
    const start = pointAt(GAUGE.start);
    expect(start.x).toBeLessThan(GAUGE.cx);
    expect(start.y).toBeGreaterThan(GAUGE.cy);
    const full = arcPath(1);
    const end = pointAt(GAUGE.start + GAUGE.sweep);
    expect(full.startsWith(`M ${start.x} ${start.y}`)).toBe(true);
    expect(full.endsWith(`${end.x} ${end.y}`)).toBe(true);
    expect(end.x).toBeGreaterThan(GAUGE.cx);
  });

  it("uses the large-arc flag only past half of the 240 degree sweep", () => {
    expect(arcPath(0.5)).toContain(" 0 0 1 "); // 120 deg
    expect(arcPath(0.76)).toContain(" 0 1 1 "); // 182 deg
    expect(arcPath(5)).toBe(arcPath(1));
  });

  it("the top of the arch is at the halfway point", () => {
    const top = pointAt(GAUGE.start + GAUGE.sweep / 2);
    expect(top.x).toBeCloseTo(GAUGE.cx, 1);
    expect(top.y).toBeCloseTo(GAUGE.cy - GAUGE.r, 1);
  });
});
