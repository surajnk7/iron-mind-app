import { HabitCard } from "@/components/shared/habit-card";
import { HABIT_ICON_COMPONENTS } from "@/components/shared/habit-icons";
import { SectionTitle } from "@/components/ui/section-title";
import type { HomeView } from "./view-model";

function dayMessage(v: HomeView): string | null {
  if (v.dayState === "met") return "Today's streak is secured. Anything more is a bonus.";
  if (v.dayState === "open" && v.required > 0) {
    return v.remaining === 1 ? "1 more habit keeps your streak today." : `${v.remaining} more habits keep your streak today.`;
  }
  return null;
}

export function HabitList({ view, onToggle }: { view: HomeView; onToggle: (id: string) => void }) {
  const message = dayMessage(view);
  return (
    <section aria-labelledby="habits-title">
      <SectionTitle meta={`${view.completed} / ${view.total} completed`}>
        <span id="habits-title">Today&apos;s Habits</span>
      </SectionTitle>
      {message && (
        <p role="status" className="mt-1 text-caption text-muted">
          {message}
        </p>
      )}
      <ul className="mt-3 flex flex-col gap-2.5">
        {view.habits.map((h) => (
          <li key={h.id}>
            <HabitCard
              icon={HABIT_ICON_COMPONENTS[h.icon]}
              title={h.name}
              tagline={h.endsTomorrow ? "Ends tomorrow" : (h.tagline ?? undefined)}
              done={h.done}
              disabled={!view.canTick}
              onToggle={() => onToggle(h.id)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
