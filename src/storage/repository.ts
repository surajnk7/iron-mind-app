import { DATA_KEYS, STORAGE_KEYS } from "./keys";
import { checkVersion, migrate } from "./migrations";
import {
  appDataSchema,
  CURRENT_SCHEMA_VERSION,
  emptyAppData,
  issuesOf,
  type AppData,
  type ValidationIssue,
} from "./schema";

/** The slice of the Web Storage API we use, so tests can run on memory and SSR can use a no-op. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStore implements KeyValueStore {
  readonly map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

/** window.localStorage, or null when unavailable (SSR, blocked storage, some private modes). */
export function browserStore(): KeyValueStore | null {
  try {
    if (typeof window === "undefined") return null;
    const s = window.localStorage;
    const probe = "ironmind__probe";
    s.setItem(probe, "1");
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- data <-> keys
/** Split app data into the per-key JSON values we persist. */
export function toKeyValues(data: AppData): Record<string, unknown> {
  return {
    [STORAGE_KEYS.user]: data.user,
    [STORAGE_KEYS.habits]: data.habits,
    [STORAGE_KEYS.entries]: data.entries,
    [STORAGE_KEYS.challenge]: { starts: data.challengeStarts },
    [STORAGE_KEYS.milestones]: data.celebrations,
    [STORAGE_KEYS.restores]: { history: data.restores },
    [STORAGE_KEYS.pauses]: { history: data.pauses },
    [STORAGE_KEYS.settings]: data.settings,
    [STORAGE_KEYS.newsPreferences]: data.newsPreferences,
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Re-assemble the unvalidated aggregate from per-key values (inverse of toKeyValues). */
export function fromKeyValues(kv: Record<string, unknown>): Record<string, unknown> {
  const wrapped = (key: string, field: string) => {
    const v = kv[key];
    return v === undefined ? undefined : isObject(v) ? v[field] : v;
  };
  return {
    user: kv[STORAGE_KEYS.user],
    habits: kv[STORAGE_KEYS.habits],
    entries: kv[STORAGE_KEYS.entries],
    challengeStarts: wrapped(STORAGE_KEYS.challenge, "starts"),
    celebrations: kv[STORAGE_KEYS.milestones],
    restores: wrapped(STORAGE_KEYS.restores, "history"),
    pauses: wrapped(STORAGE_KEYS.pauses, "history"),
    settings: kv[STORAGE_KEYS.settings],
    newsPreferences: kv[STORAGE_KEYS.newsPreferences],
  };
}

/** Fill gaps with defaults so a store written before a key existed still loads. */
function withDefaults(raw: Record<string, unknown>): Record<string, unknown> {
  const d = emptyAppData() as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(d)) out[k] = raw[k] === undefined ? d[k] : raw[k];
  return out;
}

// ---------------------------------------------------------------- results
export type LoadResult =
  | { status: "empty"; data: AppData }
  | { status: "ok"; data: AppData; migratedFrom: number | null }
  | { status: "corrupt"; problems: { key: string; message: string }[]; issues: ValidationIssue[] }
  | { status: "newer-version"; found: number; supported: number }
  | { status: "unavailable" };

export type SaveResult = { ok: true } | { ok: false; code: "unavailable" | "quota" | "invalid" | "write-failed"; message: string };

const errorCode = (e: unknown): "quota" | "write-failed" => {
  const name = e instanceof Error ? e.name : "";
  return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" ? "quota" : "write-failed";
};

export interface RollbackSnapshot {
  savedAt: string;
  reason: "import" | "reset";
  schemaVersion: number;
  data: AppData;
}

// ---------------------------------------------------------------- repository
/**
 * The only code that touches Local Storage. Everything it reads is validated; everything it writes
 * is validated first. A key that fails to parse is reported as `corrupt` and left UNTOUCHED, so the
 * app can offer to export the raw data before anything is overwritten.
 */
export class AppRepository {
  constructor(
    private readonly store: KeyValueStore | null,
    private readonly now: () => Date = () => new Date(),
  ) {}

  get available(): boolean {
    return this.store !== null;
  }

  load(): LoadResult {
    const store = this.store;
    if (!store) return { status: "unavailable" };
    try {
      const metaRaw = store.getItem(STORAGE_KEYS.meta);
      const kv: Record<string, unknown> = {};
      const problems: { key: string; message: string }[] = [];
      let any = false;
      for (const key of DATA_KEYS) {
        const raw = store.getItem(key);
        if (raw === null) continue;
        any = true;
        try {
          kv[key] = JSON.parse(raw);
        } catch {
          problems.push({ key, message: "not valid JSON" });
        }
      }
      if (problems.length) return { status: "corrupt", problems, issues: [] };
      if (!any && metaRaw === null) return { status: "empty", data: emptyAppData() };

      let version: unknown = CURRENT_SCHEMA_VERSION;
      if (metaRaw !== null) {
        try {
          version = (JSON.parse(metaRaw) as { schemaVersion?: unknown }).schemaVersion;
        } catch {
          return { status: "corrupt", problems: [{ key: STORAGE_KEYS.meta, message: "not valid JSON" }], issues: [] };
        }
      }
      const v = checkVersion(version);
      if (v.kind === "newer") return { status: "newer-version", found: v.found, supported: CURRENT_SCHEMA_VERSION };
      if (v.kind === "invalid") return { status: "corrupt", problems: [{ key: STORAGE_KEYS.meta, message: "unreadable schema version" }], issues: [] };

      let raw = fromKeyValues(kv);
      let migratedFrom: number | null = null;
      if (v.kind === "older") {
        const m = migrate(raw, v.from);
        if (!m.ok) return { status: "corrupt", problems: [{ key: STORAGE_KEYS.meta, message: `migration from v${m.atVersion} failed` }], issues: [] };
        raw = m.data;
        migratedFrom = v.from;
      }
      const parsed = appDataSchema.safeParse(withDefaults(raw));
      if (!parsed.success) return { status: "corrupt", problems: [], issues: issuesOf(parsed.error) };

      const result = { status: "ok" as const, data: parsed.data as AppData, migratedFrom };
      if (migratedFrom !== null) {
        // Keep the untouched pre-migration keys as a safety copy, then persist the upgraded data.
        // Only upgrade on disk once that copy exists; otherwise stay on the old version and retry next load.
        try {
          store.setItem(STORAGE_KEYS.preMigration, JSON.stringify({ savedAt: this.now().toISOString(), fromVersion: migratedFrom, keys: this.dumpRaw() }));
          this.save(result.data);
        } catch {
          /* leave the old data in place */
        }
      }
      return result;
    } catch {
      return { status: "unavailable" };
    }
  }

  /** Validates, then writes only the keys that changed. On failure, restores what it already wrote. */
  save(data: AppData): SaveResult {
    const store = this.store;
    if (!store) return { ok: false, code: "unavailable", message: "Storage is not available in this browser." };
    const parsed = appDataSchema.safeParse(data);
    if (!parsed.success) {
      const first = issuesOf(parsed.error, 1)[0];
      return { ok: false, code: "invalid", message: `Refusing to save invalid data (${first?.path}: ${first?.message}).` };
    }
    const next = new Map<string, string>();
    for (const [key, value] of Object.entries(toKeyValues(parsed.data as AppData))) next.set(key, JSON.stringify(value));
    next.set(STORAGE_KEYS.meta, JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, updatedAt: this.now().toISOString() }));

    const written: { key: string; before: string | null }[] = [];
    try {
      for (const [key, json] of next) {
        const before = store.getItem(key);
        if (key !== STORAGE_KEYS.meta && before === json) continue; // unchanged (also correct if another tab wrote meanwhile)
        store.setItem(key, json);
        written.push({ key, before });
      }
    } catch (e) {
      for (const { key, before } of written.reverse()) {
        try {
          if (before === null) store.removeItem(key);
          else store.setItem(key, before);
        } catch {
          /* best effort */
        }
      }
      return { ok: false, code: errorCode(e), message: "Could not save. Your device storage may be full." };
    }
    return { ok: true };
  }

  /** Removes every Iron Mind key, including the undo snapshot when `includeRollback`. */
  clear(includeRollback = true): SaveResult {
    const store = this.store;
    if (!store) return { ok: false, code: "unavailable", message: "Storage is not available in this browser." };
    try {
      for (const key of DATA_KEYS) store.removeItem(key);
      store.removeItem(STORAGE_KEYS.meta);
      if (includeRollback) {
        store.removeItem(STORAGE_KEYS.rollback);
        store.removeItem(STORAGE_KEYS.preMigration);
      }
      store.removeItem(STORAGE_KEYS.newsCache);
      store.removeItem(STORAGE_KEYS.weatherCache);
      store.removeItem(STORAGE_KEYS.remindersSent);
      return { ok: true };
    } catch {
      return { ok: false, code: "write-failed", message: "Could not clear storage." };
    }
  }

  // ---- undo snapshot
  writeRollback(data: AppData, reason: RollbackSnapshot["reason"]): SaveResult {
    if (!this.store) return { ok: false, code: "unavailable", message: "Storage is not available in this browser." };
    const snap: RollbackSnapshot = { savedAt: this.now().toISOString(), reason, schemaVersion: CURRENT_SCHEMA_VERSION, data };
    try {
      this.store.setItem(STORAGE_KEYS.rollback, JSON.stringify(snap));
      return { ok: true };
    } catch (e) {
      return { ok: false, code: errorCode(e), message: "Could not save an undo copy first, so nothing was changed." };
    }
  }

  readRollback(): RollbackSnapshot | null {
    try {
      const raw = this.store?.getItem(STORAGE_KEYS.rollback);
      if (!raw) return null;
      const snap = JSON.parse(raw) as Partial<RollbackSnapshot>;
      const parsed = appDataSchema.safeParse(snap.data);
      if (!parsed.success || typeof snap.savedAt !== "string" || !snap.reason) return null;
      return { savedAt: snap.savedAt, reason: snap.reason, schemaVersion: Number(snap.schemaVersion) || 1, data: parsed.data as AppData };
    } catch {
      return null;
    }
  }

  clearRollback(): void {
    try {
      this.store?.removeItem(STORAGE_KEYS.rollback);
    } catch {
      /* ignore */
    }
  }

  /** Raw, unvalidated key dump (for "export what's there" when the data is corrupt). */
  dumpRaw(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const key of [...DATA_KEYS, STORAGE_KEYS.meta]) {
      const v = this.store?.getItem(key);
      if (v != null) out[key] = v;
    }
    return out;
  }
}
