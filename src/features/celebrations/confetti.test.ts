import { describe, expect, it } from "vitest";
import { confettiPieces } from "./confetti";

describe("confettiPieces", () => {
  it("is deterministic for a seed and differs between seeds", () => {
    expect(confettiPieces(20, 7)).toEqual(confettiPieces(20, 7));
    expect(confettiPieces(20, 7)).not.toEqual(confettiPieces(20, 30));
  });
  it("keeps every piece inside the screen and the burst short", () => {
    for (const p of confettiPieces(200, 3)) {
      expect(p.left).toBeGreaterThanOrEqual(0);
      expect(p.left).toBeLessThanOrEqual(100);
      expect(p.delay + p.duration).toBeLessThanOrEqual(3.6);
    }
  });
});
