import { Card } from "@/components/ui/card";
import { DatePill } from "@/components/shared/date-pill";
import type { WeekDay } from "./view-model";

/** The current week, Monday first, today in a blue pill. Informational: no taps. */
export function WeekStrip({ week }: { week: WeekDay[] }) {
  return (
    <Card tone="float" pad="sm" className="relative -mt-12 flex gap-1.5" role="group" aria-label="This week">
      {week.map((d) => (
        <DatePill key={d.date} weekday={d.weekday} day={d.day} label={d.label} selected={d.isToday} interactive={false} />
      ))}
    </Card>
  );
}
