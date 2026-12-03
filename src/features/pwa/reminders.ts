/**
 * Reminders (spec 3.13, 11.2). Pure rules for WHAT to remind and WHEN; the host component does the showing.
 *
 *   Morning reminder, 08:00 to 12:00: "Keep the streak alive today."
 *   Evening reminder, 19:00 to 22:00: "You're 1 task away from maintaining your streak." (one habit short),
 *                                     otherwise "You're close to maintaining today's streak."
 *
 * Only on a day that is still open (the requirement isn't met, the day isn't paused, the journey has begun),
 * at most once each per day, and never while the person is already looking at the app.
 */
export type ReminderKind = "morning" | "evening";
export type DayState = "open" | "met" | "paused" | "inactive";

export const WINDOWS: Record<ReminderKind, { fromHour: number; toHour: number }> = {
  morning: { fromHour: 8, toHour: 12 },
  evening: { fromHour: 19, toHour: 22 },
};

export interface SentLedger {
  /** Local calendar day the flags belong to; a new day starts fresh. */
  date: string;
  morning?: true;
  evening?: true;
}

export interface ReminderInput {
  now: Date;
  /** Local calendar day, "YYYY-MM-DD". */
  today: string;
  enabled: boolean;
  dayState: DayState;
  /** Habits still to tick to meet today's requirement. */
  remaining: number;
  sent: SentLedger | null;
}

export interface Reminder {
  kind: ReminderKind;
  title: string;
  body: string;
}

export function reminderCopy(kind: ReminderKind, remaining: number): Omit<Reminder, "kind"> {
  if (kind === "morning") return { title: "Iron Mind", body: "Keep the streak alive today." };
  return { title: "Iron Mind", body: remaining === 1 ? "You're 1 task away from maintaining your streak." : "You're close to maintaining today's streak." };
}

/** The reminder that is due right now, or null. Evening wins if both windows could apply (they never overlap). */
export function dueReminder(input: ReminderInput): Reminder | null {
  if (!input.enabled || input.dayState !== "open" || input.remaining <= 0) return null;
  const hour = input.now.getHours();
  const sent = input.sent && input.sent.date === input.today ? input.sent : null;
  for (const kind of ["evening", "morning"] as const) {
    const w = WINDOWS[kind];
    if (hour >= w.fromHour && hour < w.toHour && !sent?.[kind]) return { kind, ...reminderCopy(kind, input.remaining) };
  }
  return null;
}

export function markSent(sent: SentLedger | null, today: string, kind: ReminderKind): SentLedger {
  const base: SentLedger = sent && sent.date === today ? sent : { date: today };
  return { ...base, [kind]: true };
}

export function validateLedger(raw: unknown): SentLedger | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return null;
  return { date: r.date, ...(r.morning === true ? { morning: true as const } : {}), ...(r.evening === true ? { evening: true as const } : {}) };
}
