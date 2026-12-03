/**
 * Geometry of the streak gauge: a 240 degree arch open at the bottom (Home reference).
 * Angles are SVG degrees: 0 = +x (3 o'clock), increasing clockwise. The arch starts at the
 * lower left (150 deg), passes over the top (270 deg) and ends at the lower right (30 deg).
 */
export const GAUGE = { size: { w: 220, h: 160 }, cx: 110, cy: 105, r: 90, stroke: 14, start: 150, sweep: 240 } as const;

const rad = (deg: number) => (deg * Math.PI) / 180;
const round = (n: number) => Math.round(n * 100) / 100;

export function pointAt(angleDeg: number) {
  return { x: round(GAUGE.cx + GAUGE.r * Math.cos(rad(angleDeg))), y: round(GAUGE.cy + GAUGE.r * Math.sin(rad(angleDeg))) };
}

/** Fraction of the arch to fill: clamped to 0..1, tolerant of bad input. */
export function gaugeFraction(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(1, Math.max(0, value / max));
}

/** SVG path for the first `fraction` of the arch ("" when there is nothing to draw). */
export function arcPath(fraction: number): string {
  const f = Math.min(1, Math.max(0, fraction));
  if (f === 0) return "";
  const sweep = GAUGE.sweep * f;
  const a = pointAt(GAUGE.start);
  const b = pointAt(GAUGE.start + sweep);
  return `M ${a.x} ${a.y} A ${GAUGE.r} ${GAUGE.r} 0 ${sweep > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}
