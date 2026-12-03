/**
 * Local Storage keys (spec section 10). One key per concern, so a failed or partial write can only
 * damage a small, validated piece, and V2 can map each key to a table.
 *
 * Not stored: `ironmind_streak` (streak, best, perfect days, totals). The domain engine derives
 * them from the log, so there is nothing to drift. See schema.ts.
 */
export const STORAGE_KEYS = {
  user: "ironmind_user",
  habits: "ironmind_habits",
  entries: "ironmind_daily_entries",
  challenge: "ironmind_challenge",
  milestones: "ironmind_milestones",
  restores: "ironmind_restores",
  pauses: "ironmind_pauses",
  settings: "ironmind_settings",
  newsPreferences: "ironmind_news_preferences",
  /** { schemaVersion, updatedAt } */
  meta: "ironmind_meta",
  /** Last news fetched, so the feed still reads offline. Disposable: not in backups, wiped on erase. */
  newsCache: "ironmind_news_cache",
  /** Last weather fetched, for the same reason. Disposable. */
  weatherCache: "ironmind_weather_cache",
  /** Which reminders were already shown today, so each shows at most once a day. Disposable. */
  remindersSent: "ironmind_reminders_sent",
  /** One-step undo for Restore from backup / Reset. */
  rollback: "ironmind_rollback",
  /** Untouched copy of the keys as they were before an automatic schema upgrade. */
  preMigration: "ironmind_pre_migration",
} as const;

/** Keys holding user data (everything except meta and rollback). */
export const DATA_KEYS = [
  STORAGE_KEYS.user,
  STORAGE_KEYS.habits,
  STORAGE_KEYS.entries,
  STORAGE_KEYS.challenge,
  STORAGE_KEYS.milestones,
  STORAGE_KEYS.restores,
  STORAGE_KEYS.pauses,
  STORAGE_KEYS.settings,
  STORAGE_KEYS.newsPreferences,
] as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
