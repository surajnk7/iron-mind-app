import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn (tailwind-merge with the Iron Mind type scale)", () => {
  it("keeps the colour next to a custom font size (the primary-button bug)", () => {
    expect(cn("text-h3 font-bold", "text-white")).toContain("text-white");
    expect(cn("text-h3 font-bold", "text-white")).toContain("text-h3");
    expect(cn("text-caption", "text-brand")).toBe("text-caption text-brand");
    expect(cn("text-micro", "font-bold text-brand")).toBe("text-micro font-bold text-brand");
  });

  it("keeps both in the order Button actually produces (colour first, size last)", () => {
    // cva emits variant colour classes before size classes: this is the order that broke.
    const merged = cn("bg-brand text-white shadow-cta", "h-14 px-6 text-h3");
    expect(merged).toContain("text-white");
    expect(merged).toContain("text-h3");
    expect(cn("grid size-10 text-caption font-bold", "text-navy")).toBe("grid size-10 text-caption font-bold text-navy");
  });

  it("still resolves real conflicts", () => {
    expect(cn("text-white", "text-navy")).toBe("text-navy"); // colour vs colour
    expect(cn("text-h3", "text-body")).toBe("text-body"); // size vs size
    expect(cn("p-2", "p-4")).toBe("p-4");
    expect(cn("shadow-card", "shadow-float")).toBe("shadow-float");
  });

  it("does not treat custom shadows as colours", () => {
    expect(cn("shadow-cta", "shadow-brand")).toContain("shadow-cta");
  });
});
