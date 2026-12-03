import { dayOfWeek, diffDays, type DateKey } from "@/domain/dates";

/** Taglines under the four default habits, as in the Home reference. Custom habits have none. */
export const HABIT_TAGLINES: Readonly<Record<string, string>> = {
  cybersecurity: "Learn • Build • Stay Curious",
  dsa: "Practice • Improve • Grow",
  workout: "Healthy Body • Better Mind",
  "tech-news": "Stay Informed • Stay Ahead",
};

/** Every line is taken from the reference screens or the spec: nothing invented. */
export const QUOTES: readonly string[] = [
  "Discipline today builds the freedom of tomorrow.",
  "Consistency beats intensity.",
  "Small steps every day lead to big results.",
  "Did I show up today?",
  "You became the person who showed up every day.",
  "Discipline today. Freedom tomorrow.",
];

/** One quote per day, rotating; stable for the whole day. */
export function quoteFor(today: DateKey): string {
  const n = diffDays(today, "2026-01-01");
  return QUOTES[((n % QUOTES.length) + QUOTES.length) % QUOTES.length];
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const weekdayShort = (d: DateKey) => WEEKDAYS[dayOfWeek(d)];
export const weekdayLong = (d: DateKey) => WEEKDAYS_LONG[dayOfWeek(d)];
