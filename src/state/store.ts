import { createStore, type StoreApi } from "zustand/vanilla";
import { localDateKey, type DateKey } from "@/domain/dates";
import {
  addHabit,
  applyBackup,
  completeOnboarding,
  completeWeekendCompensation,
  createBackup,
  createRawDump,
  editHabit,
  emptyAppData,
  inspectBackup,
  markChallengeSeen,
  markMilestoneSeen,
  removeHabit,
  renameUser,
  resetAllData,
  schedulePause,
  setNewsPreference,
  startChallenge,
  toggleHabit,
  undoHabitRemoval,
  undoLastRestore,
  updateSettings,
  restoreStreak,
  type AppData,
  type AppRepository,
  type BackupInspection,
  type Result,
  type RollbackSnapshot,
  type ApplyOptions,
} from "@/storage";

/**
 * The single in-memory copy of the user's data. Every change goes through a pure mutation from
 * `@/storage/mutations` (which enforces the product rules) and is persisted before it is shown:
 * if saving fails, the change is rolled back and `saveError` explains why, so what the user sees
 * is always what is on the device.
 */
export type StoreStatus = "loading" | "ready" | "unavailable" | "corrupt" | "newer-version";

export interface AppState {
  status: StoreStatus;
  data: AppData;
  /** Local calendar day. Refreshed at midnight and when the app returns to the foreground. */
  today: DateKey;
  /** Why the data couldn't be read (status "corrupt" / "newer-version"). */
  problem: string | null;
  /** Set when the last change could not be saved (and was therefore not applied). */
  saveError: string | null;
  /** A restore/reset can be undone. */
  undo: Pick<RollbackSnapshot, "savedAt" | "reason"> | null;
}

export interface AppActions {
  hydrate(): void;
  refreshToday(): void;
  clearSaveError(): void;

  completeOnboarding(input: Parameters<typeof completeOnboarding>[1]): Result<string>;
  renameUser(name: string): Result<string>;
  toggleHabit(habitId: string): Result<string>;
  addHabit(input: Parameters<typeof addHabit>[1]): Result<string>;
  removeHabit(habitId: string): Result<string>;
  undoHabitRemoval(habitId: string): Result<string>;
  editHabit(habitId: string, patch: Parameters<typeof editHabit>[2]): Result<string>;
  schedulePause(reason: unknown): Result<string>;
  restoreStreak(reason: unknown): Result<string>;
  completeCompensation(missedDate: DateKey): Result<string>;
  startChallenge(tier: Parameters<typeof startChallenge>[1]): Result<string>;
  markMilestoneSeen(day: number): void;
  markChallengeSeen(tier: Parameters<typeof markChallengeSeen>[1]): void;
  updateSettings(patch: Parameters<typeof updateSettings>[1]): void;
  setNewsPreference(category: Parameters<typeof setNewsPreference>[1], on: boolean): void;

  // Backup & Restore
  exportBackup(): { json: string; filename: string };
  exportRawData(): { json: string; filename: string };
  inspectBackupText(text: string): BackupInspection;
  restoreBackup(inspection: Extract<BackupInspection, { ok: true }>, options?: ApplyOptions): ReturnType<typeof applyBackup>;
  undoRestore(): ReturnType<typeof undoLastRestore>;
  eraseAll(options?: { keepUndo?: boolean }): ReturnType<typeof resetAllData>;
}

export type AppStore = AppState & AppActions;

export interface StoreDeps {
  repository: AppRepository;
  now?: () => Date;
  appVersion?: string;
  timeZone?: string;
}

const EPOCH_DAY: DateKey = "1970-01-01";

export function createAppStore({ repository, now = () => new Date(), appVersion = "dev", timeZone }: StoreDeps): StoreApi<AppStore> {
  const tz = () => timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const undoInfo = () => {
    const snap = repository.readRollback();
    return snap ? { savedAt: snap.savedAt, reason: snap.reason } : null;
  };

  return createStore<AppStore>()((set, get) => {
    /** Persist first; only then show the change. */
    const commit = (next: AppData): boolean => {
      const saved = repository.save(next);
      if (!saved.ok) {
        set({ saveError: saved.message });
        return false;
      }
      set({ data: next, saveError: null });
      return true;
    };

    /** Run a pure mutation against the current data and persist the result. */
    const run = <E extends string>(fn: (data: AppData, today: DateKey) => Result<E>): Result<E | "save-failed"> => {
      const { data, today, status } = get();
      if (status !== "ready") return { ok: false, code: "save-failed" };
      const result = fn(data, today);
      if (!result.ok) return result;
      return commit(result.data) ? result : { ok: false, code: "save-failed" };
    };
    const quiet = (fn: (data: AppData) => AppData) => {
      if (get().status === "ready") commit(fn(get().data));
    };

    return {
      status: "loading",
      data: emptyAppData(),
      today: EPOCH_DAY, // placeholder until hydrate(): the clock is never read while prerendering
      problem: null,
      saveError: null,
      undo: null,

      hydrate() {
        const today = localDateKey(now());
        const res = repository.load();
        switch (res.status) {
          case "ok":
          case "empty":
            set({ status: "ready", data: res.data, today, problem: null, undo: undoInfo() });
            break;
          case "unavailable":
            set({ status: "unavailable", today, problem: "This browser is blocking storage, so Iron Mind can't save your progress." });
            break;
          case "newer-version":
            set({ status: "newer-version", today, problem: `Your saved data was made by a newer version of Iron Mind (v${res.found}). Update the app to continue.` });
            break;
          case "corrupt":
            set({
              status: "corrupt",
              today,
              undo: undoInfo(),
              problem: [...res.problems.map((p) => `${p.key}: ${p.message}`), ...res.issues.map((i) => `${i.path}: ${i.message}`)].slice(0, 5).join("; "),
            });
            break;
        }
      },

      refreshToday() {
        const today = localDateKey(now());
        if (today !== get().today) set({ today });
      },
      clearSaveError: () => set({ saveError: null }),

      completeOnboarding: (input) => run((d, t) => completeOnboarding(d, input, t)),
      renameUser: (name) => run((d) => renameUser(d, name)),
      toggleHabit: (id) => run((d, t) => toggleHabit(d, id, t)),
      addHabit: (input) => run((d, t) => addHabit(d, input, t)),
      removeHabit: (id) => run((d, t) => removeHabit(d, id, t)),
      undoHabitRemoval: (id) => run((d, t) => undoHabitRemoval(d, id, t)),
      editHabit: (id, patch) => run((d, t) => editHabit(d, id, patch, t)),
      schedulePause: (reason) => run((d, t) => schedulePause(d, reason, t)),
      restoreStreak: (reason) => run((d, t) => restoreStreak(d, reason, t)),
      completeCompensation: (missed) => run((d, t) => completeWeekendCompensation(d, missed, t)),
      startChallenge: (tier) => run((d, t) => startChallenge(d, tier, t)),
      markMilestoneSeen: (day) => quiet((d) => markMilestoneSeen(d, day)),
      markChallengeSeen: (tier) => quiet((d) => markChallengeSeen(d, tier)),
      updateSettings: (patch) => quiet((d) => updateSettings(d, patch)),
      setNewsPreference: (category, on) => quiet((d) => setNewsPreference(d, category, on)),

      exportBackup() {
        const { json, filename } = createBackup(get().data, { now: now(), today: get().today, appVersion, timeZone: tz() });
        return { json, filename };
      },
      exportRawData: () => createRawDump(repository, now()),
      inspectBackupText: (text) => inspectBackup(text, { today: get().today, current: get().status === "ready" ? get().data : null }),

      restoreBackup(inspection, options) {
        const res = applyBackup(repository, inspection, options);
        get().hydrate(); // always re-read from disk: what's shown is what's stored
        return res;
      },
      undoRestore() {
        const res = undoLastRestore(repository);
        get().hydrate();
        return res;
      },
      eraseAll(options) {
        const res = resetAllData(repository, options);
        get().hydrate();
        return res;
      },
    };
  });
}
