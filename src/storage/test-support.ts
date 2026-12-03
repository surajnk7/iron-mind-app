import { addDays, type DateKey } from "@/domain/dates";
import { DEFAULT_HABITS, type AppData } from "./schema";
import { completeOnboarding, toggleHabit } from "./mutations";
import { AppRepository, MemoryStore, type KeyValueStore } from "./repository";

export const D0: DateKey = "2026-01-01"; // a Thursday
export const day = (i: number): DateKey => addDays(D0, i);

export function must<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}

/** Onboarded on D0 with the four default habits and the 100-day challenge started. */
export function onboarded(start: DateKey = D0, habitCount = 4): AppData {
  const { data } = must(
    completeOnboarding(
      { ...emptyData() },
      { name: "Asha", habits: DEFAULT_HABITS.slice(0, habitCount).map((h) => ({ name: h.name, icon: h.icon })), startChallenge: true },
      start,
    ),
  );
  return data;
}

import { emptyAppData } from "./schema";
const emptyData = emptyAppData;

/** Tick the first `k` habits on day index `i` (relative to D0). */
export function tickDay(data: AppData, i: number, k: number): AppData {
  let d = data;
  const today = day(i);
  const active = d.habits.filter((h) => h.createdOn <= today && (h.archivedOn === undefined || today < h.archivedOn));
  for (const h of active.slice(0, k)) d = must(toggleHabit(d, h.id, today)).data;
  return d;
}

/** `n` consecutive days (0..n-1) with `k` ticks each. */
export function withRun(data: AppData, n: number, k = 2): AppData {
  let d = data;
  for (let i = 0; i < n; i++) d = tickDay(d, i, k);
  return d;
}

export function repo(store: KeyValueStore = new MemoryStore(), now = new Date("2026-02-01T10:00:00Z")) {
  return { store, repo: new AppRepository(store, () => now) };
}

/** A store that throws on the Nth setItem (1-based), to simulate a full disk mid-write. */
export class FlakyStore extends MemoryStore {
  writes = 0;
  failAt: number | null = null;
  override setItem(k: string, v: string): void {
    this.writes++;
    if (this.failAt !== null && this.writes === this.failAt) {
      const e = new Error("full");
      e.name = "QuotaExceededError";
      throw e;
    }
    this.map.set(k, v);
  }
}
