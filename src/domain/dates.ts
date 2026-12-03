/**
 * Calendar-date arithmetic on "YYYY-MM-DD" keys.
 *
 * The product works in the user's LOCAL calendar days (decision Q6). All arithmetic here uses
 * UTC math on the Y-M-D triple only, so DST shifts and the machine's timezone can never move a
 * day. The only function that touches the local clock is `localDateKey`, and callers pass its
 * result into the engine, which never reads `Date.now()` itself.
 */
export type DateKey = string;

const RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const utc = (key: DateKey) => {
  const m = RE.exec(key);
  if (!m) throw new RangeError(`Invalid date key: ${key}`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
};
const fromUtc = (ms: number): DateKey => {
  const d = new Date(ms);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** True only for real calendar dates (rejects 2026-02-30, 2026-13-01, "tomorrow"). */
export function isDateKey(value: unknown): value is DateKey {
  if (typeof value !== "string") return false;
  const m = RE.exec(value);
  if (!m) return false;
  return fromUtc(Date.UTC(+m[1], +m[2] - 1, +m[3])) === value;
}

export const addDays = (key: DateKey, n: number): DateKey => fromUtc(utc(key) + n * MS_PER_DAY);

/** Whole days from `b` to `a` (a - b). */
export const diffDays = (a: DateKey, b: DateKey): number => Math.round((utc(a) - utc(b)) / MS_PER_DAY);

/** Valid keys sort lexicographically, so plain string comparison is correct. */
export const compareDates = (a: DateKey, b: DateKey): number => (a < b ? -1 : a > b ? 1 : 0);

/** 0 = Sunday ... 6 = Saturday. */
export const dayOfWeek = (key: DateKey): number => new Date(utc(key)).getUTCDay();

/** "YYYY-MM": the calendar month used by the Restore / Pause quotas. */
export const monthOf = (key: DateKey): string => key.slice(0, 7);

/** Inclusive list of days. Empty when end < start. */
export function eachDay(start: DateKey, end: DateKey): DateKey[] {
  const out: DateKey[] = [];
  const last = utc(end);
  for (let t = utc(start); t <= last; t += MS_PER_DAY) out.push(fromUtc(t));
  return out;
}

/** The user's local calendar day for a given instant. The ONLY clock-dependent helper. */
export function localDateKey(date: Date): DateKey {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * First Saturday or Sunday strictly AFTER `key` (Restore compensation due date).
 * Fri -> Sat, Sat -> Sun, Sun -> next Sat, Mon..Thu -> that week's Sat.
 */
export function nextWeekendDay(key: DateKey): DateKey {
  const dow = dayOfWeek(key);
  if (dow === 6) return addDays(key, 1);
  if (dow === 0) return addDays(key, 6);
  return addDays(key, 6 - dow);
}
