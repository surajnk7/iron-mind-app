import { describe, expect, it } from "vitest";
import {
  addDays,
  compareDates,
  dayOfWeek,
  diffDays,
  eachDay,
  isDateKey,
  localDateKey,
  monthOf,
  nextWeekendDay,
} from "./dates";

describe("isDateKey", () => {
  it.each(["2026-01-01", "2024-02-29", "2026-12-31", "0999-01-01"])("accepts %s", (v) => expect(isDateKey(v)).toBe(true));
  it.each(["2026-02-30", "2025-02-29", "2026-13-01", "2026-00-10", "2026-1-1", "26-01-01", "tomorrow", "", "2026-01-01T00:00:00Z"])(
    "rejects %j",
    (v) => expect(isDateKey(v)).toBe(false),
  );
  it.each([null, undefined, 20260101, {}, []])("rejects non-string %j", (v) => expect(isDateKey(v)).toBe(false));
});

describe("addDays / diffDays", () => {
  it("crosses month, year and leap-day boundaries", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("is exact across DST changes (US spring-forward, EU fall-back, NZ)", () => {
    // These are the days a naive `ms / 86_400_000` over LOCAL midnights goes wrong.
    expect(addDays("2026-03-07", 1)).toBe("2026-03-08");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-10-24", 1)).toBe("2026-10-25");
    expect(addDays("2026-10-25", 1)).toBe("2026-10-26");
    expect(addDays("2026-09-26", 1)).toBe("2026-09-27");
    expect(diffDays("2026-03-09", "2026-03-08")).toBe(1);
    expect(diffDays("2026-10-26", "2026-10-25")).toBe(1);
  });

  it("round-trips for 4000 consecutive days", () => {
    let k = "2020-01-01";
    for (let i = 1; i <= 4000; i++) {
      const next = addDays(k, 1);
      expect(diffDays(next, k)).toBe(1);
      expect(isDateKey(next)).toBe(true);
      k = next;
    }
    expect(addDays("2020-01-01", 4000)).toBe(k);
    expect(addDays(k, -4000)).toBe("2020-01-01");
  });

  it("diffDays is signed", () => {
    expect(diffDays("2026-01-10", "2026-01-01")).toBe(9);
    expect(diffDays("2026-01-01", "2026-01-10")).toBe(-9);
    expect(diffDays("2026-01-01", "2026-01-01")).toBe(0);
  });

  it("throws on an invalid key instead of producing a wrong day", () => {
    expect(() => addDays("2026-02-30x", 1)).toThrow(RangeError);
  });
});

describe("compareDates / monthOf / dayOfWeek / eachDay", () => {
  it("compares chronologically", () => {
    expect(compareDates("2026-01-01", "2026-01-02")).toBe(-1);
    expect(compareDates("2026-02-01", "2026-01-31")).toBe(1);
    expect(compareDates("2026-01-01", "2026-01-01")).toBe(0);
  });
  it("monthOf", () => expect(monthOf("2026-10-09")).toBe("2026-10"));
  it("dayOfWeek: 0 = Sunday", () => {
    expect(dayOfWeek("2026-01-01")).toBe(4); // Thursday
    expect(dayOfWeek("2026-01-03")).toBe(6); // Saturday
    expect(dayOfWeek("2026-01-04")).toBe(0); // Sunday
  });
  it("eachDay is inclusive and empty when reversed", () => {
    expect(eachDay("2026-01-30", "2026-02-02")).toEqual(["2026-01-30", "2026-01-31", "2026-02-01", "2026-02-02"]);
    expect(eachDay("2026-01-01", "2026-01-01")).toEqual(["2026-01-01"]);
    expect(eachDay("2026-01-02", "2026-01-01")).toEqual([]);
  });
});

describe("nextWeekendDay (restore compensation due date)", () => {
  it.each([
    ["2026-01-05", "2026-01-10", "Monday -> that Saturday"],
    ["2026-01-07", "2026-01-10", "Wednesday -> that Saturday"],
    ["2026-01-09", "2026-01-10", "Friday -> next day Saturday"],
    ["2026-01-10", "2026-01-11", "Saturday -> Sunday"],
    ["2026-01-11", "2026-01-17", "Sunday -> NEXT Saturday"],
  ])("%s -> %s (%s)", (from, to) => expect(nextWeekendDay(from)).toBe(to));

  it("is always a Saturday or Sunday, strictly after, within 6 days", () => {
    let k = "2026-01-01";
    for (let i = 0; i < 400; i++, k = addDays(k, 1)) {
      const n = nextWeekendDay(k);
      expect([0, 6]).toContain(dayOfWeek(n));
      expect(diffDays(n, k)).toBeGreaterThanOrEqual(1);
      expect(diffDays(n, k)).toBeLessThanOrEqual(6);
    }
  });
});

describe("localDateKey", () => {
  it("uses the machine's LOCAL calendar day, not UTC", () => {
    // Built from local components, so it must round-trip in any timezone.
    expect(localDateKey(new Date(2026, 0, 1, 0, 0, 0))).toBe("2026-01-01");
    expect(localDateKey(new Date(2026, 0, 1, 23, 59, 59))).toBe("2026-01-01");
    expect(localDateKey(new Date(2026, 11, 31, 23, 59, 59))).toBe("2026-12-31");
    expect(localDateKey(new Date(2026, 2, 8, 12, 0))).toBe("2026-03-08");
  });
});
