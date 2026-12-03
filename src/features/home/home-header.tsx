import Link from "next/link";
import { MapPin, Moon, Settings, Sun, Sunset } from "lucide-react";
import { WeatherIcon } from "@/components/shared/weather-icon";
import { sceneImage, type Scene } from "@/lib/scene";
import { cn } from "@/lib/utils";
import type { Weather } from "@/services/weather";

export const SCENE_GLYPH = { morning: Sun, afternoon: Sun, evening: Sunset, night: Moon } as const;

/**
 * Greeting over the time-of-day scene, with location and weather directly under it (spec 7.11: a
 * compact line, not a card). Bleeds to the screen edges and fades into the canvas.
 */
export function HomeHeader({ scene, name, location, weather }: { scene: Scene; name: string; location: string | null; weather: Weather | null }) {
  const white = scene.textOn === "white";
  const Glyph = SCENE_GLYPH[scene.id];
  return (
    <header className="relative isolate -mx-page -mt-[max(24px,env(safe-area-inset-top))] overflow-hidden pt-[max(24px,env(safe-area-inset-top))]">
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative CSS-sized scene, already optimised in Phase 0 */}
      <img src={sceneImage(scene.id, 720)} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
      <div className="absolute inset-0 -z-10" style={{ background: "linear-gradient(to bottom, transparent 50%, var(--color-canvas) 100%)" }} />
      <div className={cn("flex items-start justify-between gap-3 px-page pb-16", white ? "text-white" : "text-navy")}>
        <div className="min-w-0">
          <p className="text-h2 font-semibold">{scene.greeting},</p>
          <h1 className="flex items-center gap-2 text-h1 font-extrabold">
            <span className="min-w-0 break-words">{name}</span>
            <Glyph aria-hidden size={22} className={white ? "shrink-0 text-gold-soft" : "shrink-0 text-gold"} />
          </h1>
          <LocationWeather location={location} weather={weather} pinClass={white ? "text-white" : "text-brand"} />
        </div>
        <Link
          href="/settings"
          aria-label="Settings"
          className={cn("-mr-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-full", white ? "hover:bg-white/15" : "hover:bg-white/60")}
        >
          <Settings size={22} />
        </Link>
      </div>
    </header>
  );
}

/** "📍 Udupi • ☀ 28°C": location and weather as one compact line (spec 7.11), shared by Home and News. */
export function LocationWeather({ location, weather, pinClass = "text-brand", className }: { location: string | null; weather: Weather | null; pinClass?: string; className?: string }) {
  if (!location && !weather) return null;
  return (
    <p className={cn("mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-body font-medium", className)}>
      {location && (
        <span className="inline-flex items-center gap-1.5">
          <MapPin aria-hidden size={16} className={pinClass} />
          {location}
        </span>
      )}
      {location && weather && <span aria-hidden>•</span>}
      {weather && (
        <span className="inline-flex items-center gap-1.5">
          <WeatherIcon kind={weather.kind} isDay={weather.isDay} />
          <span className="tnum">{weather.temperatureC}°C</span>
          <span className="sr-only">{weather.label}</span>
        </span>
      )}
    </p>
  );
}
