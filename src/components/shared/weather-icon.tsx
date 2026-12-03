import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Moon, Sun, type LucideIcon } from "lucide-react";
import type { WeatherKind } from "@/services/weather";

const DAY: Record<WeatherKind, LucideIcon> = {
  clear: Sun,
  "partly-cloudy": CloudSun,
  cloudy: Cloud,
  fog: CloudFog,
  rain: CloudRain,
  snow: CloudSnow,
  thunder: CloudLightning,
};
const NIGHT: Record<WeatherKind, LucideIcon> = { ...DAY, clear: Moon };

/** Icon for a weather kind; a clear night shows the moon. */
export function WeatherIcon({ kind, isDay, size = 16, className }: { kind: WeatherKind; isDay: boolean; size?: number; className?: string }) {
  const Icon = (isDay ? DAY : NIGHT)[kind];
  return <Icon aria-hidden size={size} className={className} />;
}
