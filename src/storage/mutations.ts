import { addDays, type DateKey } from "@/domain/dates";
import { buildPause, buildRestore, completeCompensation as completeCompensationRecord, canCompleteCompensation } from "@/domain/actions";
import { evaluate } from "@/domain/evaluate";
import { activeOn, addHabit as addHabitRule, cancelRemoval, removeHabit as removeHabitRule, type HabitChangeError } from "@/domain/habits";
import { MIN_HABITS } from "@/domain/rules";
import type { ChallengeTier, EngineInput } from "@/domain/types";
import {
  DEFAULT_HABITS,
  HABIT_ICONS,
  type AppData,
  type AppSettings,
  type HabitIcon,
  type NewsCategory,
  type NewsPreferences,
  type StoredHabit,
} from "./schema";

/**
 * Every way the app changes user data, as pure functions: (data, today, ...) -> new data or a typed
 * refusal. The store calls these and persists the result, so the confirmed rules live in ONE place
 * and can never be bypassed by a screen:
 *   - ticking is for TODAY only, never on a paused day, and only habits active today;
 *   - at least 2 active habits, always (onboarding and removal);
 *   - habit additions and removals take effect tomorrow;
 *   - one pause and one restore per calendar month, a restore only for yesterday.
 */
export type Result<E extends string> = { ok: true; data: AppData } | { ok: false; code: E };
const ok = (data: AppData): { ok: true; data: AppData } => ({ ok: true, data });
const fail = <E extends string>(code: E): { ok: false; code: E } => ({ ok: false, code });

/** The engine's view of the stored data; null before onboarding. */
export function toEngineInput(data: AppData): EngineInput | null {
  if (!data.user) return null;
  return {
    startDate: data.user.createdAt,
    habits: data.habits,
    entries: data.entries,
    pauses: data.pauses,
    restores: data.restores,
    challengeStarts: data.challengeStarts,
  };
}

export const NAME_MAX = 40;
const cleanName = (raw: string) => raw.replace(/\s+/g, " ").trim();
const nameKey = (raw: string) => cleanName(raw).toLocaleLowerCase();
const isIcon = (v: unknown): v is HabitIcon => HABIT_ICONS.includes(v as HabitIcon);

/** Stable, unique, URL-safe id from a name ("Deep Work" -> "deep-work", "deep-work-2" on a clash). */
export function habitIdFor(name: string, taken: ReadonlySet<string>): string {
  const base =
    cleanName(name)
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 30) || "habit";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** Habits that still count today or later (blocks reusing a name that is in use or about to start). */
const liveHabits = (habits: readonly StoredHabit[], today: DateKey) =>
  habits.filter((h) => h.archivedOn === undefined || h.archivedOn > today);

// ------------------------------------------------------------------ onboarding
export interface OnboardingInput {
  name: string;
  /** Names + icons of the chosen habits. Default habits keep their stable ids. */
  habits: { name: string; icon: HabitIcon }[];
  startChallenge: boolean;
  settings?: Partial<AppSettings>;
}
export type OnboardingError = "already-onboarded" | "name-required" | "name-too-long" | "min-habits" | "duplicate-habit" | "bad-habit";

/** The one time habits start TODAY: no day has begun yet, so there is nothing to protect. */
export function completeOnboarding(data: AppData, input: OnboardingInput, today: DateKey): Result<OnboardingError> {
  if (data.user) return fail("already-onboarded");
  const name = cleanName(input.name);
  if (!name) return fail("name-required");
  if (name.length > NAME_MAX) return fail("name-too-long");
  if (input.habits.length < MIN_HABITS) return fail("min-habits");
  const seen = new Set<string>();
  const taken = new Set<string>();
  const habits: StoredHabit[] = [];
  for (const h of input.habits) {
    const hn = cleanName(h.name);
    if (!hn || hn.length > NAME_MAX || !isIcon(h.icon)) return fail("bad-habit");
    if (seen.has(nameKey(hn))) return fail("duplicate-habit");
    seen.add(nameKey(hn));
    const preset = DEFAULT_HABITS.find((d) => nameKey(d.name) === nameKey(hn));
    const id = preset?.id ?? habitIdFor(hn, taken);
    taken.add(id);
    habits.push({ id, name: preset?.name ?? hn, icon: h.icon, isDefault: !!preset, createdOn: today });
  }
  return ok({
    ...data,
    user: { name, createdAt: today },
    habits,
    challengeStarts: input.startChallenge ? [{ tier: 100, startedOn: today }] : [],
    settings: { ...data.settings, ...input.settings },
  });
}

// ------------------------------------------------------------------ daily ticking
export type ToggleError = "not-onboarded" | "not-found" | "not-active-today" | "paused-today";

/** Tick or un-tick a habit for today. Past days are read-only; a paused day takes no ticks. */
export function toggleHabit(data: AppData, habitId: string, today: DateKey): Result<ToggleError> {
  if (!data.user) return fail("not-onboarded");
  const habit = data.habits.find((h) => h.id === habitId);
  if (!habit) return fail("not-found");
  if (!activeOn(data.habits, today).some((h) => h.id === habitId)) return fail("not-active-today");
  if (data.pauses.some((p) => p.date === today)) return fail("paused-today");
  const entry = data.entries.find((e) => e.date === today);
  const has = entry?.completedHabitIds.includes(habitId) ?? false;
  const ids = has ? (entry?.completedHabitIds ?? []).filter((id) => id !== habitId) : [...(entry?.completedHabitIds ?? []), habitId];
  const others = data.entries.filter((e) => e.date !== today);
  return ok({ ...data, entries: ids.length ? [...others, { date: today, completedHabitIds: ids }] : others });
}

// ------------------------------------------------------------------ habit management
export type HabitManageError = HabitChangeError | "not-onboarded" | "name-required" | "name-too-long" | "duplicate-name" | "bad-icon";

export function addHabit(data: AppData, input: { name: string; icon: HabitIcon }, today: DateKey): Result<HabitManageError> {
  if (!data.user) return fail("not-onboarded");
  const name = cleanName(input.name);
  if (!name) return fail("name-required");
  if (name.length > NAME_MAX) return fail("name-too-long");
  if (!isIcon(input.icon)) return fail("bad-icon");
  if (liveHabits(data.habits, today).some((h) => nameKey(h.name) === nameKey(name))) return fail("duplicate-name");
  const id = habitIdFor(name, new Set(data.habits.map((h) => h.id)));
  const r = addHabitRule(data.habits, { id, name, icon: input.icon, isDefault: false, createdOn: today }, today);
  return r.ok ? ok({ ...data, habits: r.habits }) : fail(r.code);
}

/** Takes effect tomorrow; refused when it would leave fewer than 2 active habits. */
export function removeHabit(data: AppData, habitId: string, today: DateKey): Result<HabitManageError> {
  if (!data.user) return fail("not-onboarded");
  const r = removeHabitRule(data.habits, habitId, today);
  return r.ok ? ok({ ...data, habits: r.habits }) : fail(r.code);
}

export function undoHabitRemoval(data: AppData, habitId: string, today: DateKey): Result<HabitManageError> {
  const r = cancelRemoval(data.habits, habitId, today);
  return r.ok ? ok({ ...data, habits: r.habits }) : fail(r.code);
}

/** Rename / re-icon is cosmetic and applies at once (history keeps the id, so nothing is rewritten). */
export function editHabit(
  data: AppData,
  habitId: string,
  patch: { name?: string; icon?: HabitIcon },
  today: DateKey,
): Result<HabitManageError> {
  const target = data.habits.find((h) => h.id === habitId);
  if (!target) return fail("not-found");
  let name = target.name;
  if (patch.name !== undefined) {
    name = cleanName(patch.name);
    if (!name) return fail("name-required");
    if (name.length > NAME_MAX) return fail("name-too-long");
    if (liveHabits(data.habits, today).some((h) => h.id !== habitId && nameKey(h.name) === nameKey(name))) return fail("duplicate-name");
  }
  if (patch.icon !== undefined && !isIcon(patch.icon)) return fail("bad-icon");
  return ok({ ...data, habits: data.habits.map((h) => (h.id === habitId ? { ...h, name, icon: patch.icon ?? h.icon } : h)) });
}

// ------------------------------------------------------------------ profile
export type RenameError = "not-onboarded" | "name-required" | "name-too-long";

/** Changes the display name only. The start date (and so every streak and history) is untouched. */
export function renameUser(data: AppData, rawName: string): Result<RenameError> {
  if (!data.user) return fail("not-onboarded");
  const name = cleanName(rawName);
  if (!name) return fail("name-required");
  if (name.length > NAME_MAX) return fail("name-too-long");
  return ok({ ...data, user: { ...data.user, name } });
}

// ------------------------------------------------------------------ pause / restore
export type PauseError = "not-onboarded" | "not-started" | "already-scheduled" | "quota-used" | "reason-required";
export function schedulePause(data: AppData, reason: unknown, today: DateKey): Result<PauseError> {
  const input = toEngineInput(data);
  if (!input) return fail("not-onboarded");
  const r = buildPause(input, today, reason);
  return r.ok ? ok({ ...data, pauses: [...data.pauses, r.pause] }) : fail(r.code);
}

export type RestoreError = "not-onboarded" | "not-started" | "nothing-to-restore" | "quota-used" | "reason-required";
export function restoreStreak(data: AppData, reason: unknown, today: DateKey): Result<RestoreError> {
  const input = toEngineInput(data);
  if (!input) return fail("not-onboarded");
  const r = buildRestore(input, today, reason);
  return r.ok ? ok({ ...data, restores: [...data.restores, r.restore] }) : fail(r.code);
}

export type CompensationError = "not-onboarded" | "not-completable";
/** Any Saturday or Sunday after the restore; no deadline, no penalty. Pending until done. */
export function completeWeekendCompensation(data: AppData, missedDate: DateKey, today: DateKey): Result<CompensationError> {
  if (!data.user) return fail("not-onboarded");
  if (!canCompleteCompensation(data.restores, missedDate, today)) return fail("not-completable");
  const next = completeCompensationRecord(data.restores, missedDate, today);
  return next ? ok({ ...data, restores: next }) : fail("not-completable");
}

// ------------------------------------------------------------------ challenge, celebrations, settings
export type StartChallengeError = "not-onboarded" | "not-offered";
export function startChallenge(data: AppData, tier: ChallengeTier, today: DateKey): Result<StartChallengeError> {
  const input = toEngineInput(data);
  if (!input) return fail("not-onboarded");
  if (evaluate(input, today).challenge.offeredTier !== tier) return fail("not-offered");
  return ok({ ...data, challengeStarts: [...data.challengeStarts, { tier, startedOn: today }] });
}

export function markMilestoneSeen(data: AppData, day: number): AppData {
  if (data.celebrations.milestonesSeen.includes(day)) return data;
  return { ...data, celebrations: { ...data.celebrations, milestonesSeen: [...data.celebrations.milestonesSeen, day].sort((a, b) => a - b) } };
}

export function markChallengeSeen(data: AppData, tier: ChallengeTier): AppData {
  if (data.celebrations.challengesSeen.includes(tier)) return data;
  return { ...data, celebrations: { ...data.celebrations, challengesSeen: [...data.celebrations.challengesSeen, tier] } };
}

export const updateSettings = (data: AppData, patch: Partial<AppSettings>): AppData => ({ ...data, settings: { ...data.settings, ...patch } });

/** Turn a news category on or off. At least one always stays on, so the feed is never empty by choice. */
export function setNewsPreference(data: AppData, category: NewsCategory, on: boolean): AppData {
  if (!on && !Object.entries(data.newsPreferences).some(([k, v]) => v && k !== category)) return data;
  return { ...data, newsPreferences: { ...data.newsPreferences, [category]: on } as NewsPreferences };
}

/** Habits as shown today: active now, plus what changes tomorrow. */
export function habitListFor(data: AppData, today: DateKey) {
  const tomorrow = addDays(today, 1);
  return {
    today: activeOn(data.habits, today),
    startingTomorrow: data.habits.filter((h) => h.createdOn === tomorrow),
    endingTomorrow: data.habits.filter((h) => h.archivedOn === tomorrow && h.createdOn <= today),
  };
}
