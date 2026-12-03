import { MIN_HABITS } from "@/domain/rules";
import { NAME_MAX, type OnboardingInput } from "@/storage/mutations";
import { DEFAULT_HABITS, type HabitIcon } from "@/storage/schema";
import type { Place } from "@/services/weather";

/** Spec section 6: Welcome, Name, Notifications, Location & Weather, Habits, Challenge, Home. */
export const STEPS = ["welcome", "name", "notifications", "location", "habits", "challenge", "ready"] as const;
export type StepId = (typeof STEPS)[number];

export interface HabitChoice {
  /** Stable key for the list: preset id, or a generated one for custom habits. */
  key: string;
  name: string;
  icon: HabitIcon;
  custom: boolean;
  selected: boolean;
}

export interface OnboardingForm {
  name: string;
  /** null = not asked yet; true = permission granted; false = declined / blocked / unsupported. */
  notifications: boolean | null;
  place: Place | null;
  habits: HabitChoice[];
  /** null = not chosen yet. */
  startChallenge: boolean | null;
}

export function initialForm(): OnboardingForm {
  return {
    name: "",
    notifications: null,
    place: null,
    habits: DEFAULT_HABITS.map((h) => ({ key: h.id, name: h.name, icon: h.icon, custom: false, selected: true })),
    startChallenge: null,
  };
}

export const cleanName = (s: string) => s.replace(/\s+/g, " ").trim();
export const selectedHabits = (f: OnboardingForm) => f.habits.filter((h) => h.selected);

export function canContinue(step: StepId, f: OnboardingForm): boolean {
  switch (step) {
    case "name": {
      const n = cleanName(f.name);
      return n.length > 0 && n.length <= NAME_MAX;
    }
    case "habits":
      return selectedHabits(f).length >= MIN_HABITS;
    case "challenge":
      return f.startChallenge !== null;
    default:
      return true;
  }
}

export type AddCustomError = "name-required" | "name-too-long" | "duplicate";
/** Add a custom habit to the list (selected). Names are unique, ignoring case and spacing. */
export function addCustomHabit(f: OnboardingForm, name: string, icon: HabitIcon, key: string): { ok: true; form: OnboardingForm } | { ok: false; code: AddCustomError } {
  const n = cleanName(name);
  if (!n) return { ok: false, code: "name-required" };
  if (n.length > NAME_MAX) return { ok: false, code: "name-too-long" };
  if (f.habits.some((h) => h.name.toLocaleLowerCase() === n.toLocaleLowerCase())) return { ok: false, code: "duplicate" };
  return { ok: true, form: { ...f, habits: [...f.habits, { key, name: n, icon, custom: true, selected: true }] } };
}

export function toggleHabitChoice(f: OnboardingForm, key: string): OnboardingForm {
  return { ...f, habits: f.habits.map((h) => (h.key === key ? { ...h, selected: !h.selected } : h)) };
}

/** A custom habit can be taken back out of the list; the four defaults can only be unticked. */
export function removeCustomHabit(f: OnboardingForm, key: string): OnboardingForm {
  return { ...f, habits: f.habits.filter((h) => !(h.key === key && h.custom)) };
}

export function toOnboardingInput(f: OnboardingForm): OnboardingInput {
  const place = f.place;
  return {
    name: f.name,
    habits: selectedHabits(f).map((h) => ({ name: h.name, icon: h.icon })),
    startChallenge: f.startChallenge === true,
    settings: {
      notifications: f.notifications === true,
      weather: place !== null,
      location: place?.name ?? null,
      latitude: place?.latitude ?? null,
      longitude: place?.longitude ?? null,
    },
  };
}
