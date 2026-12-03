import Link from "next/link";
import { CalendarDays, ChartNoAxesColumn, ChevronRight, MapPin, Sun, type LucideIcon } from "lucide-react";
import { WeatherIcon } from "@/components/shared/weather-icon";
import { Card } from "@/components/ui/card";
import type { Weather } from "@/services/weather";

function Cell({ href, icon: Icon, glyph, title, sub }: { href: string; icon?: LucideIcon; glyph?: React.ReactNode; title: string; sub: string }) {
  return (
    <li className="min-w-0">
      <Link href={href} className="flex h-full min-h-[76px] flex-col justify-between gap-2 rounded-md p-2">
        <span className="flex items-start justify-between">
          {glyph ?? (Icon && <Icon aria-hidden size={22} className="text-brand" />)}
          <ChevronRight aria-hidden size={14} className="mt-1 shrink-0 text-faint" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-caption font-bold text-navy">{title}</span>
          <span className="block truncate text-micro text-muted">{sub}</span>
        </span>
      </Link>
    </li>
  );
}

/** The four shortcuts under the habits (Home reference): Location, Weather, Calendar, Progress. */
export function QuickLinks({ location, weather }: { location: string | null; weather: Weather | null }) {
  return (
    <Card pad="none" className="mt-5">
      <ul className="grid grid-cols-4 divide-x divide-line p-1.5" aria-label="Shortcuts">
        <Cell href="/settings/location" icon={MapPin} title="Location" sub={location ?? "Add place"} />
        <Cell
          href="/settings/location"
          icon={weather ? undefined : Sun}
          glyph={weather ? <WeatherIcon kind={weather.kind} isDay={weather.isDay} size={22} className="text-brand" /> : undefined}
          title="Weather"
          sub={weather ? `${weather.temperatureC}°C • ${weather.label}` : "Not set"}
        />
        <Cell href="/journey/calendar" icon={CalendarDays} title="Calendar" sub="View schedule" />
        <Cell href="/journey" icon={ChartNoAxesColumn} title="Progress" sub="View stats" />
      </ul>
    </Card>
  );
}
