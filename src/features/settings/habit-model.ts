import { addDays, type DateKey } from "@/domain/dates";
import { activeOn } from "@/domain/habits";
import { MIN_HABITS, requiredFor } from "@/domain/rules";
import type { AppData, HabitIcon } from "@/storage/schema";

export interface ManagedHabit {
  id: string;
  name: string;
  icon: HabitIcon;
  /** "active": counts today and tomorrow. "ending": counts today, gone tomorrow (undo-able today).
   *  "starting": added today, first counts tomorrow. */
  status: "active" | "ending" | "starting";
  /** Removing it now would still leave at least 2 habits tomorrow. */
  canRemove: boolean;
}

export interface HabitManagement {
  habits: ManagedHabit[];
  /** Habits that count today / tomorrow, and how many of them a successful day needs. */
  today: { total: number; required: number };
  tomorrow: { total: number; required: number };
  /** Tomorrow differs from today (an add or removal is waiting). */
  changesTomorrow: boolean;
}

/** What Settings > Habits shows. Adds and removals take effect tomorrow; at least 2 habits always remain. */
export function buildHabitManagement(data: AppData, today: DateKey): HabitManagement {
  const tomorrow = addDays(today, 1);
  const countToday = activeOn(data.habits, today).length;
  const countTomorrow = activeOn(data.habits, tomorrow).length;

  const rows: ManagedHabit[] = data.habits
    .filter((h) => h.archivedOn === undefined || h.archivedOn > today) // already-gone habits live only in history
    .map((h) => {
      const status: ManagedHabit["status"] = h.createdOn > today ? "starting" : h.archivedOn !== undefined ? "ending" : "active";
      return { id: h.id, name: h.name, icon: h.icon, status, canRemove: status !== "ending" && countTomorrow - 1 >= MIN_HABITS };
    });
  // Today's list first, then what starts tomorrow; original order inside each group.
  const rank = { active: 0, ending: 0, starting: 1 } as const;
  rows.sort((a, b) => rank[a.status] - rank[b.status]);

  return {
    habits: rows,
    today: { total: countToday, required: requiredFor(countToday) },
    tomorrow: { total: countTomorrow, required: requiredFor(countTomorrow) },
    changesTomorrow: countToday !== countTomorrow || data.habits.some((h) => h.createdOn === tomorrow || h.archivedOn === tomorrow),
  };
}
