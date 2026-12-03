"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, LocateFixed, MapPin, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { coordinateLabel, reverseGeocode, searchPlaces, type Place } from "@/services/weather";

/**
 * Pick a place for the weather line: search a city (Open-Meteo geocoding) or use the device
 * location. Used by onboarding and Settings. Never blocks: failures show a short message.
 */
export function PlacePicker({ value, onChange }: { value: Place | null; onChange: (p: Place | null) => void }) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [state, setState] = useState<"idle" | "searching" | "empty" | "offline">("idle");
  const [geo, setGeo] = useState<"idle" | "asking" | "denied" | "unavailable">("idle");
  const seq = useRef(0);

  const active = query.trim().length >= 2;

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const mine = ++seq.current;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setState("searching");
      const res = await searchPlaces(q, (u, i) => fetch(u, i), ctl.signal);
      if (mine !== seq.current) return; // a newer search superseded this one
      if (!res.ok) {
        setResults([]);
        setState(res.code === "network" ? "offline" : "idle");
      } else {
        setResults(res.places);
        setState(res.places.length ? "idle" : "empty");
      }
    }, 350);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [query]);

  const useDevice = () => {
    if (!("geolocation" in navigator)) return setGeo("unavailable");
    setGeo("asking");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        // Name the spot: the picker shows the city or locality, never a generic label.
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 8_000);
        const named = await reverseGeocode(latitude, longitude, (u, i) => fetch(u, i), ctl.signal);
        clearTimeout(timer);
        setGeo("idle");
        // No name available (offline, unnamed area): show the coordinates; the saved name is filled in later when a lookup works.
        const place = named.ok ? named.place : { name: coordinateLabel(latitude, longitude), region: "" };
        onChange({ id: "device", ...place, latitude, longitude });
      },
      (err) => setGeo(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { timeout: 10_000, maximumAge: 10 * 60_000 },
    );
  };

  return (
    <div className="space-y-3">
      {value && (
        <div className="flex items-center gap-3 rounded-md border border-brand bg-brand-wash p-3" data-testid="selected-place">
          <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-white">
            <Check size={16} strokeWidth={3} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-bold text-navy">{value.name}</p>
            {value.region && <p className="truncate text-caption text-muted">{value.region}</p>}
          </div>
          <button type="button" onClick={() => onChange(null)} className="min-h-11 px-2 text-caption font-bold text-brand">
            Change
          </button>
        </div>
      )}

      {!value && (
        <>
          <label htmlFor={inputId} className="sr-only">
            Search for a city
          </label>
          <div className="relative">
            <Search aria-hidden size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id={inputId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for your city"
              autoComplete="off"
              enterKeyHint="search"
              className="h-12 w-full rounded-full border border-line-strong bg-surface pl-11 pr-4 text-body text-navy placeholder:text-muted"
            />
          </div>
          <div aria-live="polite" className="min-h-5 text-caption text-muted">
            {active && state === "searching" && "Searching..."}
            {active && state === "empty" && "No places found. Try another spelling."}
            {active && state === "offline" && "Can't search right now. Check your connection, or skip for now."}
          </div>
          {active && results.length > 0 && (
            <ul className="divide-y divide-line overflow-hidden rounded-md border border-line bg-surface">
              {results.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onChange(p)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-tint">
                    <MapPin aria-hidden size={18} className="shrink-0 text-brand" />
                    <span className="min-w-0">
                      <span className="block truncate text-body font-semibold text-navy">{p.name}</span>
                      {p.region && <span className="block truncate text-caption text-muted">{p.region}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button size="md" variant="secondary" className="w-full" leadingIcon={<LocateFixed size={18} />} disabled={geo === "asking"} onClick={useDevice}>
            {geo === "asking" ? "Finding you..." : "Use my current location"}
          </Button>
          <p role="status" className="text-caption text-muted">
            {geo === "denied" && "Location access is blocked in your browser. Search for your city instead."}
            {geo === "unavailable" && "Couldn't get your location. Search for your city instead."}
          </p>
        </>
      )}
    </div>
  );
}
