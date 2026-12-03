"use client";

import { MapPin } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { PlacePicker } from "@/features/onboarding/place-picker";
import { appStore, useApp } from "@/state/app-store";
import type { Place } from "@/services/weather";

/** Settings > Location & Weather: the place behind the Home weather line (spec 10.9). */
export function LocationSettings() {
  const status = useApp((s) => s.status);
  const settings = useApp((s) => s.data.settings);
  const onboarded = useApp((s) => s.data.user !== null);
  if (status !== "ready" || !onboarded) return null;

  const value: Place | null =
    settings.weather && settings.location && settings.latitude !== null && settings.longitude !== null
      ? { id: "saved", name: settings.location, region: "", latitude: settings.latitude, longitude: settings.longitude }
      : null;

  return (
    <section id="location" aria-label="Location and weather">
      <Card pad="lg" className="space-y-4">
        <div className="flex items-start gap-3">
          <IconCircle icon={MapPin} />
          <p className="text-body text-navy">Shows your city and today&apos;s weather on Home. Your place is saved only on this device.</p>
        </div>
        <PlacePicker
          value={value}
          onChange={(p) =>
            appStore.getState().updateSettings(
              p ? { weather: true, location: p.name, latitude: p.latitude, longitude: p.longitude } : { weather: false, location: null, latitude: null, longitude: null },
            )
          }
        />
      </Card>
    </section>
  );
}
