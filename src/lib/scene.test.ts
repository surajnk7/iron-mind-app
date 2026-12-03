import { describe, expect, it } from "vitest";
import { sceneForHour, SCENES } from "./scene";

describe("sceneForHour", () => {
  it.each([
    [5, "morning"], [11, "morning"],
    [12, "afternoon"], [16, "afternoon"],
    [17, "evening"], [20, "evening"],
    [21, "night"], [23, "night"], [0, "night"], [4, "night"],
  ])("hour %i -> %s", (hour, id) => {
    expect(sceneForHour(hour).id).toBe(id);
  });

  it("normalises out-of-range hours", () => {
    expect(sceneForHour(24).id).toBe("night");
    expect(sceneForHour(29).id).toBe("morning"); // 29 % 24 = 5
    expect(sceneForHour(-1).id).toBe("night"); // 23
  });

  it("only night uses white header text (decision D1, Option B)", () => {
    expect(Object.values(SCENES).filter((s) => s.textOn === "white").map((s) => s.id)).toEqual(["night"]);
  });
});
