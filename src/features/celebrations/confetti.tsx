"use client";

import { useMemo } from "react";
import { m, useReducedMotion } from "framer-motion";

const PALETTE = ["#1b62ee", "#6aa0f8", "#f88018", "#e9a21f", "#ffe08a"] as const;

/** Small deterministic PRNG so the pieces are stable across renders (and testable). */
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

export function confettiPieces(count: number, seed: number) {
  const rnd = mulberry32(seed);
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    left: Math.round(rnd() * 100),
    delay: Math.round(rnd() * 600) / 1000,
    duration: 1.8 + Math.round(rnd() * 1200) / 1000,
    drift: Math.round((rnd() - 0.5) * 80),
    spin: Math.round((rnd() - 0.5) * 720),
    w: 5 + Math.round(rnd() * 5),
    h: 9 + Math.round(rnd() * 6),
    color: PALETTE[Math.floor(rnd() * PALETTE.length)],
  }));
}

/** One-shot burst of falling confetti behind the content. Skipped entirely for reduced motion. */
export function Confetti({ count = 36, seed = 7 }: { count?: number; seed?: number }) {
  const reduce = useReducedMotion();
  const pieces = useMemo(() => confettiPieces(count, seed), [count, seed]);
  if (reduce) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" data-testid="confetti">
      {pieces.map((p) => (
        <m.span
          key={p.id}
          className="absolute -top-4 rounded-[2px]"
          style={{ left: `${p.left}%`, width: p.w, height: p.h, backgroundColor: p.color }}
          initial={{ y: -20, x: 0, opacity: 0, rotate: 0 }}
          animate={{ y: 620, x: p.drift, opacity: [0, 1, 1, 0], rotate: p.spin }}
          transition={{ duration: p.duration, delay: p.delay, ease: "easeIn", times: [0, 0.1, 0.8, 1] }}
        />
      ))}
    </div>
  );
}
