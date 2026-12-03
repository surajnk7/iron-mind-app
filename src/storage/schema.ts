import * as z from "zod/mini";
import en from "zod/v4/locales/en.js";
import { isDateKey, type DateKey } from "@/domain/dates";
import { REASONS, type ChallengeTier } from "@/domain/types";

/**
 * Persisted shapes (spec section 10, extended) and their runtime validators.
 *
 * Differences from the spec's example JSON, all deliberate:
 *   - habits and daily entries reference habits by a stable `id`, not by display name, so renaming
 *     a habit never rewrites history;
 *   - habits carry `createdOn` / `archivedOn` so past days keep the habit list they had;
 *   - streak, challenge progress and milestones are NOT stored: the domain engine derives them
 *     from the log on every load, so they can never drift from the history. A backup carries a
 *     read-only `summary` of them instead, for the preview and an integrity cross-check.
 */

// zod/mini keeps the bundle small (about a quarter of the full library); it ships without error
// wording, so load the English messages the Restore preview shows.
z.config(en());

export const CURRENT_SCHEMA_VERSION = 1;

/** Sanity ceilings (not product limits): keep a hostile or corrupt file from exhausting memory. */
export const LIMITS = { habits: 100, entries: 40_000, pauses: 600, restores: 600, challengeStarts: 100, backupBytes: 8 * 1024 * 1024 } as const;

export const HABIT_ICONS = [
  "shield",
  "code",
  "dumbbell",
  "newspaper",
  "book-open",
  "languages",
  "brain",
  "laptop",
  "pencil",
  "target",
  "heart",
  "flask-conical",
  "music",
  "sprout",
] as const;
export type HabitIcon = (typeof HABIT_ICONS)[number];

export const NEWS_CATEGORIES = ["AI", "Cybersecurity", "Programming", "Cloud", "Startups"] as const;
export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

const dateKey = z.string().check(z.refine(isDateKey, "must be a calendar date like 2026-09-24")) as unknown as z.ZodMiniType<DateKey>;
const text = (max: number) => z.string().check(z.trim(), z.minLength(1), z.maxLength(max));
const reason = z.enum(REASONS);
const tier = z.union([z.literal(100), z.literal(200), z.literal(365), z.literal(1000)]) as unknown as z.ZodMiniType<ChallengeTier>;

export const habitSchema = z.object({
  id: text(64),
  name: text(40),
  icon: z.enum(HABIT_ICONS),
  isDefault: z.boolean(),
  createdOn: dateKey,
  archivedOn: z.optional(dateKey),
});

export const userSchema = z.object({
  name: text(40),
  /** The first day that counts (onboarding day). Earlier days are never "missed". */
  createdAt: dateKey,
});

export const entrySchema = z.object({
  date: dateKey,
  completedHabitIds: z.array(text(64)).check(z.maxLength(LIMITS.habits)),
});

export const pauseSchema = z.object({ date: dateKey, reason, createdOn: dateKey });

export const restoreSchema = z.object({
  missedDate: dateKey,
  usedOn: dateKey,
  reason,
  compensation: z.object({ dueDate: dateKey, completedOn: z.optional(dateKey) }),
});

export const challengeStartSchema = z.object({ tier, startedOn: dateKey });

/** Which celebrations the user has already seen, so a milestone is announced once. */
export const celebrationsSchema = z.object({
  milestonesSeen: z.array(z.int().check(z.positive())).check(z.maxLength(20)),
  challengesSeen: z.array(tier).check(z.maxLength(8)),
});

export const settingsSchema = z.object({
  notifications: z.boolean(),
  weather: z.boolean(),
  /** Display name of the chosen place (spec: "Udupi"). */
  location: z.nullable(z.string().check(z.trim(), z.maxLength(80))),
  latitude: z.nullable(z.number().check(z.gte(-90), z.lte(90))),
  longitude: z.nullable(z.number().check(z.gte(-180), z.lte(180))),
});

export const newsPreferencesSchema = z.object({
  AI: z.boolean(),
  Cybersecurity: z.boolean(),
  Programming: z.boolean(),
  Cloud: z.boolean(),
  Startups: z.boolean(),
});

/** Everything the app persists. `user: null` means onboarding has not been completed. */
export const appDataSchema = z.object({
  user: z.nullable(userSchema),
  habits: z.array(habitSchema).check(z.maxLength(LIMITS.habits)),
  entries: z.array(entrySchema).check(z.maxLength(LIMITS.entries)),
  pauses: z.array(pauseSchema).check(z.maxLength(LIMITS.pauses)),
  restores: z.array(restoreSchema).check(z.maxLength(LIMITS.restores)),
  challengeStarts: z.array(challengeStartSchema).check(z.maxLength(LIMITS.challengeStarts)),
  celebrations: celebrationsSchema,
  settings: settingsSchema,
  newsPreferences: newsPreferencesSchema,
});

export type StoredHabit = z.infer<typeof habitSchema>;
export type AppUser = z.infer<typeof userSchema>;
export type AppSettings = z.infer<typeof settingsSchema>;
export type NewsPreferences = z.infer<typeof newsPreferencesSchema>;
export type Celebrations = z.infer<typeof celebrationsSchema>;
export type AppData = {
  user: AppUser | null;
  habits: StoredHabit[];
  entries: { date: DateKey; completedHabitIds: string[] }[];
  pauses: { date: DateKey; reason: (typeof REASONS)[number]; createdOn: DateKey }[];
  restores: { missedDate: DateKey; usedOn: DateKey; reason: (typeof REASONS)[number]; compensation: { dueDate: DateKey; completedOn?: DateKey } }[];
  challengeStarts: { tier: ChallengeTier; startedOn: DateKey }[];
  celebrations: Celebrations;
  settings: AppSettings;
  newsPreferences: NewsPreferences;
};

export const DEFAULT_HABITS: readonly { id: string; name: string; icon: HabitIcon }[] = [
  { id: "cybersecurity", name: "Cybersecurity", icon: "shield" },
  { id: "dsa", name: "DSA", icon: "code" },
  { id: "workout", name: "Workout", icon: "dumbbell" },
  { id: "tech-news", name: "Tech News", icon: "newspaper" },
];

export function emptyAppData(): AppData {
  return {
    user: null,
    habits: [],
    entries: [],
    pauses: [],
    restores: [],
    challengeStarts: [],
    celebrations: { milestonesSeen: [], challengesSeen: [] },
    settings: { notifications: false, weather: false, location: null, latitude: null, longitude: null },
    newsPreferences: { AI: true, Cybersecurity: true, Programming: true, Cloud: true, Startups: true },
  };
}

export interface ValidationIssue {
  path: string;
  message: string;
}

/** Human-readable issues from a zod error (path like `habits[2].name`). */
export function issuesOf(error: z.core.$ZodError, limit = 20): ValidationIssue[] {
  return error.issues.slice(0, limit).map((i) => ({
    path: i.path.map((p, idx) => (typeof p === "number" ? `[${p}]` : idx === 0 ? String(p) : `.${String(p)}`)).join(""),
    message: i.message,
  }));
}
