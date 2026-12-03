import { addDays, compareDates, diffDays, isDateKey, monthOf, type DateKey } from "./dates";
import { PAUSES_PER_MONTH, RESTORES_PER_MONTH } from "./rules";
import type { Pause, Restore } from "./types";

/**
 * "Effective" restores and pauses: the records the engine honours.
 *
 * Stored data can be wrong (a hand-edited or imported backup, a bug). The engine therefore only
 * honours records that match the rules, and reports how many it ignored:
 *   - a restore must be used exactly one day after the day it rescues (the 24-hour window);
 *   - a pause must be created exactly one day before the day it covers (decision Q10);
 *   - at most one of each per calendar month (the first by date wins).
 * Honouring a restore for any old day would let a crafted file bridge any gap.
 *
 * Records stamped AFTER `today` (device clock moved back, forged file) are ignored as well, the
 * same way future entries are, so that "the log as of day t" never depends on what comes later.
 */
export function effectiveRestores(restores: readonly Restore[], today: DateKey): { valid: Restore[]; ignored: number } {
  const shaped = restores
    .filter(
      (r) =>
        isDateKey(r?.missedDate) &&
        isDateKey(r?.usedOn) &&
        diffDays(r.usedOn, r.missedDate) === 1 &&
        compareDates(r.usedOn, today) <= 0,
    )
    .sort((a, b) => compareDates(a.usedOn, b.usedOn));
  const perMonth = new Map<string, number>();
  const valid: Restore[] = [];
  for (const r of shaped) {
    const m = monthOf(r.usedOn);
    const n = perMonth.get(m) ?? 0;
    if (n < RESTORES_PER_MONTH) {
      valid.push(r);
      perMonth.set(m, n + 1);
    }
  }
  return { valid, ignored: restores.length - valid.length };
}

export function effectivePauses(pauses: readonly Pause[], today: DateKey): { valid: Pause[]; ignored: number } {
  const shaped = pauses
    .filter(
      (p) =>
        isDateKey(p?.date) &&
        isDateKey(p?.createdOn) &&
        diffDays(p.date, p.createdOn) === 1 &&
        compareDates(p.createdOn, today) <= 0,
    )
    .sort((a, b) => compareDates(a.createdOn, b.createdOn));
  const perMonth = new Map<string, number>();
  const valid: Pause[] = [];
  for (const p of shaped) {
    const m = monthOf(p.createdOn);
    const n = perMonth.get(m) ?? 0;
    if (n < PAUSES_PER_MONTH) {
      valid.push(p);
      perMonth.set(m, n + 1);
    }
  }
  return { valid, ignored: pauses.length - valid.length };
}

export interface Quota {
  /** "YYYY-MM" of `today`. */
  month: string;
  limit: number;
  used: number;
  available: number;
}

const quota = (month: string, limit: number, used: number): Quota => ({
  month,
  limit,
  used,
  available: Math.max(0, limit - used),
});

/** Unused quota never carries forward: each calendar month starts fresh (decision Q9). */
export function restoreQuota(restores: readonly Restore[], today: DateKey): Quota {
  const month = monthOf(today);
  const used = effectiveRestores(restores, today).valid.filter((r) => monthOf(r.usedOn) === month).length;
  return quota(month, RESTORES_PER_MONTH, used);
}

export function pauseQuota(pauses: readonly Pause[], today: DateKey): Quota {
  const month = monthOf(today);
  const used = effectivePauses(pauses, today).valid.filter((p) => monthOf(p.createdOn) === month).length;
  return quota(month, PAUSES_PER_MONTH, used);
}

export const tomorrowOf = (today: DateKey): DateKey => addDays(today, 1);
