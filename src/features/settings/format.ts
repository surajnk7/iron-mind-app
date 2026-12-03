import type { DateKey } from "@/domain/dates";

/** "2026-01-05" -> "5 Jan 2026". Fixed to UTC so server and browser always agree. */
export function formatDay(key: DateKey | null): string {
  if (!key) return "none";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));
}

/** An ISO timestamp as a local date + time, for "backed up on". */
export function formatStamp(iso: string | null): string {
  if (!iso) return "unknown";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "unknown"
    : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
