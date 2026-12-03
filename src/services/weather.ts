/**
 * Open-Meteo client (spec 9.8: free, no API key). Three calls only:
 *   - geocoding search: "Udupi" -> places with coordinates
 *   - reverse lookup: device coordinates -> the city or locality name (BigDataCloud's keyless
 *     client endpoint; Open-Meteo has no reverse geocoding)
 *   - current conditions for a coordinate
 * Everything takes an injectable `fetch` so it is testable offline, and every failure resolves to a
 * typed result: weather is a nicety, so it must never break a screen.
 */
export type Fetch = (input: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export interface Place {
  id: string;
  name: string;
  /** "Karnataka, India": context to tell same-named places apart. */
  region: string;
  latitude: number;
  longitude: number;
}

export const WEATHER_KINDS = ["clear", "partly-cloudy", "cloudy", "fog", "rain", "snow", "thunder"] as const;
export type WeatherKind = (typeof WEATHER_KINDS)[number];
export interface Weather {
  kind: WeatherKind;
  /** Short spoken label: "Sunny", "Rainy"... */
  label: string;
  temperatureC: number;
  isDay: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

export type PlaceSearch = { ok: true; places: Place[] } | { ok: false; code: "too-short" | "network" | "bad-response" };

export async function searchPlaces(query: string, fetchFn: Fetch, signal?: AbortSignal): Promise<PlaceSearch> {
  const q = query.trim();
  if (q.length < 2) return { ok: false, code: "too-short" };
  try {
    const res = await fetchFn(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`, { signal });
    if (!res.ok) return { ok: false, code: "network" };
    const body = await res.json();
    const results = isObj(body) && Array.isArray(body.results) ? body.results : [];
    const places: Place[] = [];
    for (const r of results) {
      if (!isObj(r) || typeof r.name !== "string" || typeof r.latitude !== "number" || typeof r.longitude !== "number") continue;
      if (Math.abs(r.latitude) > 90 || Math.abs(r.longitude) > 180) continue;
      const region = [r.admin1, r.country].filter((x): x is string => typeof x === "string" && x !== "").join(", ");
      places.push({ id: String(r.id ?? `${r.latitude},${r.longitude}`), name: r.name.slice(0, 80), region, latitude: r.latitude, longitude: r.longitude });
    }
    return { ok: true, places };
  } catch {
    return { ok: false, code: "network" };
  }
}

/* ------------------------------------------------------------ naming a device location */

/** "13.34°N, 74.74°E": the label used when the device position can't be turned into a place name. */
export function coordinateLabel(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(2)}°${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(2)}°${lon < 0 ? "W" : "E"}`;
}

const LEGACY_PLACEHOLDER = "Current location";
const COORDINATE_LABEL = /^\d+(\.\d+)?°[NS], \d+(\.\d+)?°[EW]$/;

/** True for a saved name that is only a stand-in ("Current location", or bare coordinates) and should be replaced by a real place name. */
export function isPlaceholderPlaceName(name: string | null): boolean {
  if (name === null) return false;
  const n = name.trim();
  return n === LEGACY_PLACEHOLDER || COORDINATE_LABEL.test(n);
}

export type ReverseResult = { ok: true; place: Pick<Place, "name" | "region"> } | { ok: false; code: "network" | "bad-response" | "no-name" };

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** City or locality (and "State, Country") for a coordinate. Never returns a generic stand-in: no name means no result. */
export async function reverseGeocode(lat: number, lon: number, fetchFn: Fetch, signal?: AbortSignal): Promise<ReverseResult> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return { ok: false, code: "bad-response" };
  try {
    const res = await fetchFn(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&localityLanguage=en`, { signal });
    if (!res.ok) return { ok: false, code: "network" };
    const body = await res.json();
    if (!isObj(body)) return { ok: false, code: "bad-response" };
    const name = text(body.city) || text(body.locality) || text(body.principalSubdivision);
    if (!name) return { ok: false, code: "no-name" };
    const region = [text(body.principalSubdivision), text(body.countryName)].filter((x, i, all) => x !== "" && x !== name && all.indexOf(x) === i).join(", ");
    return { ok: true, place: { name: name.slice(0, 80), region } };
  } catch {
    return { ok: false, code: "network" };
  }
}

/** WMO weather interpretation codes -> what we show. */
export function describeWeatherCode(code: number, isDay: boolean): Pick<Weather, "kind" | "label"> {
  if (code === 0) return { kind: "clear", label: isDay ? "Sunny" : "Clear" };
  if (code === 1 || code === 2) return { kind: "partly-cloudy", label: "Partly cloudy" };
  if (code === 3) return { kind: "cloudy", label: "Cloudy" };
  if (code === 45 || code === 48) return { kind: "fog", label: "Foggy" };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { kind: "rain", label: "Rainy" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { kind: "snow", label: "Snowy" };
  if (code >= 95 && code <= 99) return { kind: "thunder", label: "Thunderstorm" };
  return { kind: "cloudy", label: "Cloudy" };
}

export type WeatherResult = { ok: true; weather: Weather } | { ok: false; code: "network" | "bad-response" };

export async function fetchWeather(lat: number, lon: number, fetchFn: Fetch, signal?: AbortSignal): Promise<WeatherResult> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return { ok: false, code: "bad-response" };
  try {
    const res = await fetchFn(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,weather_code,is_day&timezone=auto`,
      { signal },
    );
    if (!res.ok) return { ok: false, code: "network" };
    const body = await res.json();
    const cur = isObj(body) && isObj(body.current) ? body.current : null;
    if (!cur || typeof cur.temperature_2m !== "number" || typeof cur.weather_code !== "number") return { ok: false, code: "bad-response" };
    const isDay = cur.is_day !== 0;
    return { ok: true, weather: { ...describeWeatherCode(cur.weather_code, isDay), temperatureC: Math.round(cur.temperature_2m), isDay } };
  } catch {
    return { ok: false, code: "network" };
  }
}

/* ------------------------------------------------------------ the offline copy */

/** A saved reading older than this is not shown as "the weather" any more. */
export const WEATHER_KEEP_MS = 3 * 60 * 60 * 1000;

export interface SavedWeather {
  /** Rounded coordinates the reading is for, so a moved place never shows the old city's weather. */
  key: string;
  at: number;
  weather: Weather;
}

/** Validates what was in storage; null unless it is a recent reading for this exact place. */
export function validateSavedWeather(raw: unknown, key: string, nowMs: number): SavedWeather | null {
  if (!isObj(raw) || raw.key !== key || typeof raw.at !== "number" || !isObj(raw.weather)) return null;
  const w = raw.weather;
  if (nowMs - raw.at > WEATHER_KEEP_MS || raw.at > nowMs + 60_000) return null;
  if (!WEATHER_KINDS.includes(w.kind as WeatherKind) || typeof w.label !== "string" || typeof w.temperatureC !== "number" || !Number.isFinite(w.temperatureC) || typeof w.isDay !== "boolean") return null;
  return { key, at: raw.at, weather: { kind: w.kind as WeatherKind, label: w.label.slice(0, 40), temperatureC: Math.round(w.temperatureC), isDay: w.isDay } };
}
