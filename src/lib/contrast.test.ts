import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "./contrast";

/** Reads the REAL token file, so editing a colour that breaks AA fails the build. */
const css = readFileSync(path.resolve(__dirname, "../styles/tokens.css"), "utf8");
const token = (name: string) => {
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`token --color-${name} not found`);
  return m[1];
};
const AA = 4.5;

describe("contrast helper", () => {
  it("black on white is 21:1", () => expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 0));
});

describe("AA guarantees for every text/background pair we ship", () => {
  const pairs: [string, string, string][] = [
    ["white", "brand", "primary button text"],
    ["white", "brand-strong", "pressed button text"],
    ["brand", "brand-soft", "pill / active tab label"],
    ["brand", "surface", "secondary button + ghost text"],
    ["navy", "canvas", "body text on page"],
    ["navy", "surface", "text on cards"],
    ["navy", "tint", "text on completed habit / stat tiles"],
    ["navy", "brand-wash", "text on banner"],
    ["muted", "surface", "secondary text on cards"],
    ["muted", "canvas", "secondary text on page"],
    ["muted", "tint", "secondary text on tinted tiles"],
    ["navy", "heat-1", "calendar level 1"],
    ["navy", "heat-2", "calendar level 2"],
    ["navy", "heat-3", "calendar level 3"],
    ["white", "heat-4", "calendar level 4"],
    ["white", "danger", "destructive button"],
  ];
  const hex = (n: string) => (n === "white" ? "#ffffff" : token(n));
  it.each(pairs)("%s on %s (%s) >= 4.5:1", (fg, bg) => {
    expect(contrast(hex(fg), hex(bg))).toBeGreaterThanOrEqual(AA);
  });

  it("`faint` is documented decorative-only: it must NOT be used for text", () => {
    expect(contrast(token("faint"), "#ffffff")).toBeLessThan(AA);
  });
});
