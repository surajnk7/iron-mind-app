import { compareDates, diffDays, isDateKey, localDateKey, type DateKey } from "@/domain/dates";
import { evaluate } from "@/domain/evaluate";
import { activeOn, habitRuleReport } from "@/domain/habits";
import { addDays } from "@/domain/dates";
import { checkVersion, migrate } from "./migrations";
import { toEngineInput } from "./mutations";
import { AppRepository } from "./repository";
import { appDataSchema, CURRENT_SCHEMA_VERSION, emptyAppData, issuesOf, LIMITS, type AppData, type ValidationIssue } from "./schema";
import { canonicalJson, sha256Hex } from "./sha256";

/**
 * Backup & Restore (JSON export / import).
 *
 * Export writes one self-describing file. Import is a pipeline that NEVER touches stored data until
 * the user has seen a preview and confirmed:
 *
 *   text -> size -> JSON -> envelope (is it ours?) -> schema version -> migrate -> validate
 *        -> cross-checks (habit rules, unknown ids, engine diagnostics, checksum, summary)
 *        -> { errors block | warnings inform } + preview + comparison with current data
 *
 * Applying writes an undo snapshot first, saves, reads the result back and compares it; if anything
 * differs it puts the previous data back.
 */
export const BACKUP_FORMAT = "iron-mind-backup";
export const BACKUP_APP = "Iron Mind";

export interface BackupSummary {
  userName: string | null;
  startDate: DateKey | null;
  habitsTotal: number;
  habitsActive: number;
  entries: number;
  firstEntry: DateKey | null;
  lastEntry: DateKey | null;
  currentStreak: number;
  bestStreak: number;
  totalCompletedDays: number;
  perfectDays: number;
  milestones: number[];
  activeChallenge: number | null;
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  app: typeof BACKUP_APP;
  schemaVersion: number;
  /** ISO timestamp (UTC). */
  exportedAt: string;
  /** The local calendar day of export (what "today" meant to the user). */
  exportedOn: DateKey;
  appVersion: string;
  timeZone: string;
  /** Derived, informational. Recomputed on import; a mismatch only warns. */
  summary: BackupSummary;
  checksum: { algorithm: "SHA-256"; value: string };
  data: AppData;
}

export interface ExportContext {
  now: Date;
  /** Local calendar day (defaults to the machine's). */
  today?: DateKey;
  appVersion: string;
  timeZone?: string;
}

export function summarize(data: AppData, today: DateKey): BackupSummary {
  const input = toEngineInput(data);
  const dates = data.entries.map((e) => e.date).sort(compareDates);
  const ev = input ? evaluate(input, today) : null;
  return {
    userName: data.user?.name ?? null,
    startDate: data.user?.createdAt ?? null,
    habitsTotal: data.habits.length,
    habitsActive: activeOn(data.habits, today).length,
    entries: data.entries.length,
    firstEntry: dates[0] ?? null,
    lastEntry: dates[dates.length - 1] ?? null,
    currentStreak: ev?.streak.current ?? 0,
    bestStreak: ev?.streak.best ?? 0,
    totalCompletedDays: ev?.totals.completedDays ?? 0,
    perfectDays: ev?.totals.perfectDays ?? 0,
    milestones: ev?.milestones.map((m) => m.day) ?? [],
    activeChallenge: ev?.challenge.activeTier ?? null,
  };
}

export function createBackup(data: AppData, ctx: ExportContext): { file: BackupFile; json: string; filename: string } {
  const today = ctx.today ?? localDateKey(ctx.now);
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    app: BACKUP_APP,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: ctx.now.toISOString(),
    exportedOn: today,
    appVersion: ctx.appVersion,
    timeZone: ctx.timeZone ?? "",
    summary: summarize(data, today),
    checksum: { algorithm: "SHA-256", value: sha256Hex(canonicalJson(data)) },
    data,
  };
  return { file, json: JSON.stringify(file, null, 2), filename: `iron-mind-backup-${today}.json` };
}

// ------------------------------------------------------------------ inspection
export interface Finding {
  code: string;
  message: string;
  /** Extra detail (a count, a list of paths). */
  issues?: ValidationIssue[];
}

export interface BackupPreview {
  userName: string;
  startDate: DateKey;
  exportedAt: string | null;
  exportedOn: DateKey | null;
  appVersion: string | null;
  schemaVersion: number;
  habits: { name: string; icon: string; status: "active" | "starts-tomorrow" | "ending-tomorrow" | "removed" }[];
  counts: { entries: number; pauses: number; restores: number; challengeStarts: number };
  firstEntry: DateKey | null;
  lastEntry: DateKey | null;
  /** Recomputed by the rules engine as of TODAY (what the user would see after restoring). */
  now: { current: number; best: number; completedDays: number; perfectDays: number; milestones: number[]; activeChallenge: number | null; challengeProgress: number | null };
  /** As of the export day, when the backup is older than today. */
  asOfExport: { current: number; best: number } | null;
  /** Days between the export and today. */
  staleDays: number;
  /** What this device holds right now (replaced on restore); null on a fresh install. */
  replaces: { userName: string; entries: number; current: number; best: number; firstEntry: DateKey | null; lastEntry: DateKey | null } | null;
}

export type BackupInspection =
  | { ok: false; errors: Finding[]; warnings: Finding[] }
  | { ok: true; data: AppData; warnings: Finding[]; preview: BackupPreview; upgradedFrom: number | null };

export interface InspectContext {
  today: DateKey;
  /** The data currently on the device, to show what a restore would replace. */
  current?: AppData | null;
}

const err = (code: string, message: string, issues?: ValidationIssue[]): Finding => ({ code, message, issues });
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function inspectBackup(text: string, ctx: InspectContext): BackupInspection {
  const warnings: Finding[] = [];
  const fail = (...errors: Finding[]): BackupInspection => ({ ok: false, errors, warnings });

  if (text.length > LIMITS.backupBytes) return fail(err("too-large", "This file is too large to be an Iron Mind backup."));
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail(err("not-json", "This file isn't valid JSON, so it can't be an Iron Mind backup."));
  }
  if (!isObject(parsed)) return fail(err("not-iron-mind", "This file doesn't look like an Iron Mind backup."));
  if (parsed.format !== BACKUP_FORMAT || !isObject(parsed.data)) {
    return fail(err("not-iron-mind", "This file doesn't look like an Iron Mind backup. Choose a file exported from Iron Mind."));
  }

  // ---- version detection + migration
  const version = checkVersion(parsed.schemaVersion);
  if (version.kind === "invalid") return fail(err("version-missing", "This backup has no readable version, so it can't be restored safely."));
  if (version.kind === "newer") {
    return fail(err("version-newer", `This backup was made by a newer version of Iron Mind (format v${version.found}). Update the app, then try again.`));
  }
  let raw = parsed.data;
  let upgradedFrom: number | null = null;
  if (version.kind === "older") {
    const m = migrate(raw, version.from);
    if (!m.ok) return fail(err("migration-failed", `This backup (format v${version.from}) couldn't be upgraded. Nothing was changed.`));
    raw = m.data;
    upgradedFrom = version.from;
    warnings.push(err("upgraded", `This backup uses an older format (v${version.from}) and will be upgraded to v${CURRENT_SCHEMA_VERSION}.`));
  }

  // ---- structure
  const result = appDataSchema.safeParse(raw);
  if (!result.success) {
    return fail(err("invalid-data", "Some of the data in this backup is damaged or has an unexpected shape. Nothing was changed.", issuesOf(result.error)));
  }
  const data = result.data as AppData;
  if (!data.user) return fail(err("no-profile", "This backup has no profile (it was exported before setup was finished), so there is nothing to restore."));

  // ---- the confirmed habit rules
  const rules = habitRuleReport(data.habits, data.user.createdAt, ctx.today);
  if (rules.todayBelowMinimum || rules.tomorrowBelowMinimum) {
    return fail(err("habits-below-minimum", "This backup has fewer than 2 active habits, which Iron Mind doesn't allow. Nothing was changed."));
  }

  // ---- integrity + cross-checks (warnings: the user may have edited the file on purpose)
  const stored = isObject(parsed.checksum) ? parsed.checksum : null;
  if (!stored || typeof stored.value !== "string") {
    warnings.push(err("checksum-missing", "This backup has no integrity checksum, so it can't be checked for changes."));
  } else if (upgradedFrom === null && stored.value !== sha256Hex(canonicalJson(data))) {
    warnings.push(err("checksum-mismatch", "This file was changed after it was exported (the integrity check doesn't match). Review the preview carefully."));
  }

  const habitIds = new Set(data.habits.map((h) => h.id));
  const unknown = data.entries.reduce((n, e) => n + e.completedHabitIds.filter((id) => !habitIds.has(id)).length, 0);
  if (unknown) warnings.push(err("unknown-habit-ticks", `${unknown} completed-habit record${unknown === 1 ? "" : "s"} point to habits that aren't in the backup and will be ignored.`));

  const input = toEngineInput(data);
  if (!input) return fail(err("no-profile", "This backup has no profile."));
  const ev = evaluate(input, ctx.today);
  const d = ev.diagnostics;
  if (d.futureEntries) warnings.push(err("future-entries", `${d.futureEntries} entr${d.futureEntries === 1 ? "y is" : "ies are"} dated in the future and will be ignored.`));
  if (d.beforeStartEntries) warnings.push(err("before-start-entries", `${d.beforeStartEntries} entr${d.beforeStartEntries === 1 ? "y is" : "ies are"} dated before the start date and will be ignored.`));
  if (d.ignoredRestores) warnings.push(err("ignored-restores", `${d.ignoredRestores} restore record${d.ignoredRestores === 1 ? "" : "s"} don't follow the rules (one per month, for yesterday only) and will be ignored.`));
  if (d.ignoredPauses) warnings.push(err("ignored-pauses", `${d.ignoredPauses} pause record${d.ignoredPauses === 1 ? "" : "s"} don't follow the rules (one per month, for tomorrow only) and will be ignored.`));
  if (rules.daysBelowMinimum.length) warnings.push(err("days-below-minimum", `${rules.daysBelowMinimum.length} past day${rules.daysBelowMinimum.length === 1 ? "" : "s"} had fewer than 2 habits, so they can't count as successful.`));

  const exportedOn = isDateKey(parsed.exportedOn) ? parsed.exportedOn : null;
  const staleDays = exportedOn ? Math.max(0, diffDays(ctx.today, exportedOn)) : 0;
  if (exportedOn && compareDates(exportedOn, ctx.today) > 0) {
    warnings.push(err("exported-in-future", "This backup says it was exported in the future. Check this device's date."));
  }
  if (staleDays > 1) {
    warnings.push(err("stale-backup", `This backup was made ${staleDays} days ago. Days since then without progress will count as missed, so your streak may read lower than when you exported.`));
  }
  const s = isObject(parsed.summary) ? parsed.summary : null;
  if (s && exportedOn && upgradedFrom === null) {
    const atExport = evaluate(input, exportedOn);
    if (typeof s.currentStreak === "number" && (s.currentStreak !== atExport.streak.current || s.bestStreak !== atExport.streak.best)) {
      warnings.push(err("summary-mismatch", "The streak recorded in the file's summary doesn't match what its data works out to. The data is used, not the summary."));
    }
  }

  // ---- preview
  const tomorrow = addDays(ctx.today, 1);
  const dates = data.entries.map((e) => e.date).sort(compareDates);
  const cur = ctx.current && ctx.current.user ? ctx.current : null;
  const curInput = cur ? toEngineInput(cur) : null;
  const curEv = curInput ? evaluate(curInput, ctx.today) : null;
  const curDates = cur ? cur.entries.map((e) => e.date).sort(compareDates) : [];
  const preview: BackupPreview = {
    userName: data.user.name,
    startDate: data.user.createdAt,
    exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : null,
    exportedOn,
    appVersion: typeof parsed.appVersion === "string" ? parsed.appVersion : null,
    schemaVersion: version.kind === "older" ? version.from : CURRENT_SCHEMA_VERSION,
    habits: data.habits.map((h) => ({
      name: h.name,
      icon: h.icon,
      status:
        h.createdOn === tomorrow
          ? "starts-tomorrow"
          : compareDates(h.createdOn, tomorrow) > 0
            ? "starts-tomorrow"
            : h.archivedOn === undefined || compareDates(h.archivedOn, tomorrow) > 0
              ? "active"
              : h.archivedOn === tomorrow
                ? "ending-tomorrow"
                : "removed",
    })),
    counts: { entries: data.entries.length, pauses: data.pauses.length, restores: data.restores.length, challengeStarts: data.challengeStarts.length },
    firstEntry: dates[0] ?? null,
    lastEntry: dates[dates.length - 1] ?? null,
    now: {
      current: ev.streak.current,
      best: ev.streak.best,
      completedDays: ev.totals.completedDays,
      perfectDays: ev.totals.perfectDays,
      milestones: ev.milestones.map((m) => m.day),
      activeChallenge: ev.challenge.activeTier,
      challengeProgress: ev.challenge.progress,
    },
    asOfExport: exportedOn && staleDays > 0 && compareDates(exportedOn, data.user.createdAt) >= 0 ? (() => {
      const e = evaluate(input, exportedOn);
      return { current: e.streak.current, best: e.streak.best };
    })() : null,
    staleDays,
    replaces: cur && curEv
      ? {
          userName: cur.user?.name ?? "",
          entries: cur.entries.length,
          current: curEv.streak.current,
          best: curEv.streak.best,
          firstEntry: curDates[0] ?? null,
          lastEntry: curDates[curDates.length - 1] ?? null,
        }
      : null,
  };
  return { ok: true, data, warnings, preview, upgradedFrom };
}

// ------------------------------------------------------------------ apply / undo / reset
export type ApplyError = "snapshot-failed" | "write-failed" | "verify-failed" | "storage-unavailable" | "current-data-unreadable";
export type ApplyResult =
  | { ok: true; undoAvailable: boolean }
  | { ok: false; code: ApplyError; message: string; restoredPrevious: boolean };

export interface ApplyOptions {
  /** Set after the user confirmed they want to overwrite unreadable current data (no undo exists for it). */
  overwriteUnreadable?: boolean;
}

/**
 * Replace everything on the device with the inspected backup.
 * 1) snapshot current data for undo (abort if that fails)  2) save  3) read back and compare
 * 4) on any problem put the previous data back.
 */
export function applyBackup(repo: AppRepository, inspection: Extract<BackupInspection, { ok: true }>, options: ApplyOptions = {}): ApplyResult {
  if (!repo.available) return { ok: false, code: "storage-unavailable", message: "Storage isn't available in this browser.", restoredPrevious: false };
  const before = repo.load();
  let previous: AppData | null;
  if (before.status === "ok" || before.status === "empty") {
    previous = before.data;
    const snap = repo.writeRollback(previous, "import");
    if (!snap.ok) return { ok: false, code: "snapshot-failed", message: snap.message, restoredPrevious: true };
  } else if (options.overwriteUnreadable) {
    previous = null;
  } else {
    return { ok: false, code: "current-data-unreadable", message: "The data on this device couldn't be read. Export it first, or confirm you want to replace it.", restoredPrevious: true };
  }

  const saved = repo.save(inspection.data);
  if (!saved.ok) return { ok: false, code: "write-failed", message: saved.message, restoredPrevious: true };

  const after = repo.load();
  const same = after.status === "ok" && canonicalJson(after.data) === canonicalJson(inspection.data);
  if (!same) {
    const reverted = previous ? repo.save(previous).ok : false;
    return { ok: false, code: "verify-failed", message: "The restored data couldn't be verified, so the previous data was put back.", restoredPrevious: reverted };
  }
  return { ok: true, undoAvailable: previous !== null };
}

export function undoLastRestore(repo: AppRepository): { ok: true; data: AppData } | { ok: false; code: "nothing-to-undo" | "write-failed"; message: string } {
  const snap = repo.readRollback();
  if (!snap) return { ok: false, code: "nothing-to-undo", message: "There's nothing to undo." };
  const saved = repo.save(snap.data);
  if (!saved.ok) return { ok: false, code: "write-failed", message: saved.message };
  repo.clearRollback();
  return { ok: true, data: snap.data };
}

/** Erase all data on this device. `keepUndo` (default) leaves a one-step undo snapshot. */
export function resetAllData(repo: AppRepository, options: { keepUndo?: boolean } = {}): { ok: true; undoAvailable: boolean } | { ok: false; message: string } {
  const keepUndo = options.keepUndo ?? true;
  const current = repo.load();
  let undoAvailable = false;
  if (keepUndo && current.status === "ok") {
    const snap = repo.writeRollback(current.data, "reset");
    if (!snap.ok) return { ok: false, message: snap.message };
    undoAvailable = true;
  }
  const cleared = repo.clear(!keepUndo);
  if (!cleared.ok) return { ok: false, message: cleared.message };
  return { ok: true, undoAvailable };
}

/** Last resort when stored data is corrupt: everything that's there, unvalidated, as a file. */
export function createRawDump(repo: AppRepository, now: Date): { json: string; filename: string } {
  const stamp = localDateKey(now);
  return {
    json: JSON.stringify({ format: "iron-mind-raw-dump", exportedAt: now.toISOString(), keys: repo.dumpRaw() }, null, 2),
    filename: `iron-mind-raw-data-${stamp}.json`,
  };
}

export { emptyAppData };
