"use client";

import { useMemo } from "react";
import { appStore, useApp, useEvaluation } from "@/state/app-store";
import { useWeather } from "@/services/use-weather";
import { CelebrationHost } from "@/features/celebrations/celebration-host";
import { HabitList } from "./habit-list";
import { HomeHeader } from "./home-header";
import { ProgressCard } from "./progress-card";
import { QuickLinks } from "./quick-links";
import { StatusBanner } from "./status-banner";
import { useScene } from "./use-scene";
import { buildHomeView } from "./view-model";
import { WeekStrip } from "./week-strip";

/** Loading placeholder with the real layout's proportions, so nothing jumps when data arrives. */
export function HomeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="animate-pulse">
      <div className="-mx-page -mt-6 h-48 bg-tint" />
      <div className="-mt-12 h-[88px] rounded-lg bg-surface shadow-float" />
      <div className="mt-4 h-72 rounded-lg bg-tint" />
      <div className="mt-6 space-y-2.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[84px] rounded-lg bg-tint" />
        ))}
      </div>
    </div>
  );
}

export function HomeScreen() {
  const status = useApp((s) => s.status);
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const ev = useEvaluation();
  const scene = useScene();

  const onboarded = status === "ready" && data.user !== null;
  const view = useMemo(() => (ev && onboarded ? buildHomeView(data, ev, today) : null), [ev, onboarded, data, today]);
  const { weather: weatherOn, latitude, longitude, location } = data.settings;
  const weather = useWeather(weatherOn, latitude, longitude);

  if (status === "loading" || (status === "ready" && (!view || !scene))) return <HomeSkeleton />;
  if (!view || !scene) return null; // corrupt / unavailable: the banner above explains, Settings offers recovery

  return (
    <div className="space-y-4">
      <div>
        <HomeHeader scene={scene} name={view.name} location={weatherOn || location ? location : null} weather={weather} />
        <WeekStrip week={view.week} />
      </div>
      {view.banner && <StatusBanner banner={view.banner} onMarkSessionDone={(d) => appStore.getState().completeCompensation(d)} />}
      <ProgressCard view={view} />
      <HabitList view={view} onToggle={(id) => appStore.getState().toggleHabit(id)} />
      <QuickLinks location={location} weather={weather} />
      <CelebrationHost />
    </div>
  );
}
