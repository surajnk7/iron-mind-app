import { describe, expect, it } from "vitest";
import { coordinateLabel, describeWeatherCode, fetchWeather, isPlaceholderPlaceName, reverseGeocode, searchPlaces, validateSavedWeather, type Fetch } from "./weather";

const respond = (body: unknown, ok = true): Fetch => async () => ({ ok, json: async () => body });
const boom: Fetch = async () => {
  throw new Error("offline");
};

describe("searchPlaces", () => {
  it("maps geocoding results, building a region label", async () => {
    const f = respond({ results: [{ id: 1, name: "Udupi", admin1: "Karnataka", country: "India", latitude: 13.34, longitude: 74.74 }, { name: "Udupi", latitude: 1, longitude: 2 }] });
    const r = await searchPlaces("Udupi", f);
    expect(r).toEqual({
      ok: true,
      places: [
        { id: "1", name: "Udupi", region: "Karnataka, India", latitude: 13.34, longitude: 74.74 },
        { id: "1,2", name: "Udupi", region: "", latitude: 1, longitude: 2 },
      ],
    });
  });
  it("encodes the query and asks for a small page", async () => {
    let url = "";
    await searchPlaces("São Paulo & co", async (u) => ((url = u), { ok: true, json: async () => ({}) }));
    expect(url).toContain("name=S%C3%A3o%20Paulo%20%26%20co");
    expect(url).toContain("count=6");
  });
  it("no results is an empty list, not an error", async () => expect(await searchPlaces("zzzz", respond({}))).toEqual({ ok: true, places: [] }));
  it("drops malformed or out-of-range results", async () => {
    const r = await searchPlaces("x1", respond({ results: [null, { name: 5 }, { name: "Bad", latitude: 91, longitude: 0 }, { name: "Ok", latitude: 10, longitude: 10 }] }));
    expect(r.ok && r.places.map((p) => p.name)).toEqual(["Ok"]);
  });
  it("too short, offline and HTTP errors are typed", async () => {
    expect(await searchPlaces(" a ", respond({}))).toEqual({ ok: false, code: "too-short" });
    expect(await searchPlaces("Udupi", boom)).toEqual({ ok: false, code: "network" });
    expect(await searchPlaces("Udupi", respond({}, false))).toEqual({ ok: false, code: "network" });
  });
});

describe("fetchWeather", () => {
  const body = { current: { temperature_2m: 27.6, weather_code: 0, is_day: 1 } };
  it("parses current conditions and rounds the temperature", async () => {
    expect(await fetchWeather(13.34, 74.74, respond(body))).toEqual({ ok: true, weather: { kind: "clear", label: "Sunny", temperatureC: 28, isDay: true } });
  });
  it("clear at night reads 'Clear', not 'Sunny'", async () => {
    const r = await fetchWeather(1, 1, respond({ current: { temperature_2m: 20, weather_code: 0, is_day: 0 } }));
    expect(r.ok && r.weather).toMatchObject({ label: "Clear", isDay: false });
  });
  it("rejects bad coordinates and bad bodies, survives network failure", async () => {
    expect(await fetchWeather(NaN, 0, respond(body))).toEqual({ ok: false, code: "bad-response" });
    expect(await fetchWeather(0, 181, respond(body))).toEqual({ ok: false, code: "bad-response" });
    expect(await fetchWeather(1, 1, respond({ current: { temperature_2m: "hot" } }))).toEqual({ ok: false, code: "bad-response" });
    expect(await fetchWeather(1, 1, boom)).toEqual({ ok: false, code: "network" });
    expect(await fetchWeather(1, 1, respond(body, false))).toEqual({ ok: false, code: "network" });
  });
  it("sends rounded coordinates and the timezone", async () => {
    let url = "";
    await fetchWeather(13.3409, 74.7421, async (u) => ((url = u), { ok: true, json: async () => body }));
    expect(url).toContain("latitude=13.3409&longitude=74.7421");
    expect(url).toContain("timezone=auto");
  });
});

describe("describeWeatherCode", () => {
  it.each([
    [0, "clear"], [1, "partly-cloudy"], [2, "partly-cloudy"], [3, "cloudy"], [45, "fog"], [53, "rain"], [65, "rain"], [81, "rain"],
    [73, "snow"], [86, "snow"], [95, "thunder"], [99, "thunder"], [999, "cloudy"],
  ])("code %i -> %s", (code, kind) => expect(describeWeatherCode(code, true).kind).toBe(kind));
});

describe("validateSavedWeather", () => {
  const now = 1_000_000_000_000;
  const good = { key: "13.340,74.740", at: now - 60 * 60_000, weather: { kind: "clear", label: "Sunny", temperatureC: 27.6, isDay: true } };
  it("accepts a recent reading for the same place", () => {
    expect(validateSavedWeather(good, "13.340,74.740", now)?.weather).toEqual({ kind: "clear", label: "Sunny", temperatureC: 28, isDay: true });
  });
  it("rejects another place, an old reading, a future one, and junk", () => {
    expect(validateSavedWeather(good, "1.000,2.000", now)).toBeNull();
    expect(validateSavedWeather({ ...good, at: now - 4 * 3_600_000 }, good.key, now)).toBeNull();
    expect(validateSavedWeather({ ...good, at: now + 3_600_000 }, good.key, now)).toBeNull();
    expect(validateSavedWeather({ ...good, weather: { ...good.weather, kind: "lava" } }, good.key, now)).toBeNull();
    expect(validateSavedWeather({ ...good, weather: { ...good.weather, temperatureC: "hot" } }, good.key, now)).toBeNull();
    expect(validateSavedWeather(null, good.key, now)).toBeNull();
    expect(validateSavedWeather("x", good.key, now)).toBeNull();
  });
});

describe("reverseGeocode", () => {
  const udupi = { city: "Udupi", locality: "Manipal", principalSubdivision: "Karnataka", countryName: "India" };
  it("names the city, with state and country as the region", async () => {
    expect(await reverseGeocode(13.34, 74.74, respond(udupi))).toEqual({ ok: true, place: { name: "Udupi", region: "Karnataka, India" } });
  });
  it("falls back to the locality, then the state, when there is no city", async () => {
    expect(await reverseGeocode(1, 2, respond({ city: "", locality: "Manipal", principalSubdivision: "Karnataka", countryName: "India" }))).toEqual({ ok: true, place: { name: "Manipal", region: "Karnataka, India" } });
    expect(await reverseGeocode(1, 2, respond({ principalSubdivision: "Karnataka", countryName: "India" }))).toEqual({ ok: true, place: { name: "Karnataka", region: "India" } });
  });
  it("does not repeat the name in the region", async () => {
    expect(await reverseGeocode(1, 2, respond({ city: "Singapore", countryName: "Singapore" }))).toEqual({ ok: true, place: { name: "Singapore", region: "" } });
  });
  it("sends rounded coordinates in English", async () => {
    let url = "";
    await reverseGeocode(13.340012345, -74.7400999, async (u) => ((url = u), { ok: true, json: async () => udupi }));
    expect(url).toContain("latitude=13.3400");
    expect(url).toContain("longitude=-74.7401");
    expect(url).toContain("localityLanguage=en");
  });
  it("never invents a name: no name, bad bodies, HTTP errors and offline are typed failures", async () => {
    expect(await reverseGeocode(0, 0, respond({ city: "", countryName: "" }))).toEqual({ ok: false, code: "no-name" });
    expect(await reverseGeocode(0, 0, respond(null))).toEqual({ ok: false, code: "bad-response" });
    expect(await reverseGeocode(0, 0, respond({}, false))).toEqual({ ok: false, code: "network" });
    expect(await reverseGeocode(0, 0, boom)).toEqual({ ok: false, code: "network" });
    expect(await reverseGeocode(95, 0, respond(udupi))).toEqual({ ok: false, code: "bad-response" });
  });
  it("trims and caps what the service returns", async () => {
    const r = await reverseGeocode(1, 2, respond({ city: "  " + "A".repeat(200) + " " }));
    expect(r.ok && r.place.name).toHaveLength(80);
  });
});

describe("placeholder names", () => {
  it("formats coordinates for the fallback label", () => {
    expect(coordinateLabel(13.3412, 74.7421)).toBe("13.34°N, 74.74°E");
    expect(coordinateLabel(-33.8688, -70.6693)).toBe("33.87°S, 70.67°W");
  });
  it("recognises stand-ins that should be replaced, and nothing else", () => {
    expect(isPlaceholderPlaceName("Current location")).toBe(true);
    expect(isPlaceholderPlaceName("13.34°N, 74.74°E")).toBe(true);
    expect(isPlaceholderPlaceName(coordinateLabel(-1.5, -2.5))).toBe(true);
    expect(isPlaceholderPlaceName("Udupi")).toBe(false);
    expect(isPlaceholderPlaceName("Current Location Cafe")).toBe(false);
    expect(isPlaceholderPlaceName(null)).toBe(false);
  });
});
