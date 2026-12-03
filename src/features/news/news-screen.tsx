"use client";

import { useMemo, useState } from "react";
import { Bell, ChevronRight, CloudOff, Newspaper, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { MountainArt } from "@/features/challenge/art";
import { LocationWeather, SCENE_GLYPH } from "@/features/home/home-header";
import { useScene } from "@/features/home/use-scene";
import { useWeather } from "@/services/use-weather";
import { CATEGORY_LABELS, NEWS_CATEGORIES, countByCategory, timeAgo, type NewsCategory } from "@/services/news";
import { appStore, useApp } from "@/state/app-store";
import { cn } from "@/lib/utils";
import { ArticleRow } from "./article-row";
import { CATEGORY_ICONS } from "./category-icons";
import { useNews } from "./use-news";

const PAGE = 10;

export function NewsScreen() {
  const status = useApp((s) => s.status);
  const data = useApp((s) => s.data);
  const scene = useScene();
  const { weather: weatherOn, latitude, longitude, location } = data.settings;
  const weather = useWeather(weatherOn, latitude, longitude);

  const enabled = useMemo(() => NEWS_CATEGORIES.filter((c) => data.newsPreferences[c]), [data.newsPreferences]);
  const news = useNews(status === "ready" ? enabled : []);
  const [picked, setPicked] = useState<NewsCategory | null>(null);
  const [showing, setShowing] = useState(PAGE);
  const [sheet, setSheet] = useState(false);

  const articles = useMemo(() => news.result?.articles ?? [], [news.result]);
  const counts = useMemo(() => countByCategory(articles), [articles]);
  const filter = picked && enabled.includes(picked) ? picked : null;
  const visible = useMemo(() => (filter ? articles.filter((a) => a.category === filter) : articles), [articles, filter]);
  const Glyph = scene ? SCENE_GLYPH[scene.id] : null;
  const name = data.user?.name ?? "";
  const statusInfo = news.result?.status;

  const choose = (c: NewsCategory) => {
    setPicked((p) => (p === c ? null : c));
    setShowing(PAGE);
  };

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {scene ? <p className="text-h2 font-semibold text-navy">{scene.greeting}{name ? "," : ""}</p> : <p className="h-7" />}
          <h1 className="flex items-center gap-2 text-h1 font-extrabold text-navy">
            {name ? <span className="min-w-0 break-words">{name}</span> : <span>Tech News</span>}
            {Glyph && <Glyph aria-hidden size={22} className="shrink-0 text-gold" />}
          </h1>
          <LocationWeather location={weatherOn || location ? location : null} weather={weather} className="text-navy" />
        </div>
        {/* decorative, as in the reference: the spec gives the bell no destination */}
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-navy shadow-card">
          <Bell size={20} />
        </span>
      </header>

      <Card tone="wash" pad="md" className="relative overflow-hidden" data-testid="digest">
        <MountainArt className="absolute -right-2 top-0 h-24 w-36 opacity-80" />
        <div className="relative flex items-center gap-3">
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-md bg-surface text-brand shadow-card">
            <Newspaper size={24} />
          </span>
          <div className="min-w-0">
            <h2 className="text-h2 font-bold text-navy">Today&apos;s Tech Digest</h2>
            <p className="text-caption text-muted">Stay updated. Stay ahead.</p>
          </div>
        </div>
        <ul className="relative mt-4 grid grid-cols-3 gap-2" aria-label="Updates by category">
          {enabled.slice(0, 3).map((c) => {
            const Icon = CATEGORY_ICONS[c];
            const on = filter === c;
            return (
              <li key={c} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => choose(c)}
                  className={cn("flex h-full w-full min-w-0 flex-col items-start gap-1 rounded-md border p-2.5 text-left", on ? "border-brand bg-surface" : "border-line bg-surface/80")}
                >
                  <Icon aria-hidden size={16} className="text-brand" />
                  <span className="w-full truncate text-micro font-semibold text-navy">{c === "AI" ? "AI" : CATEGORY_LABELS[c]}</span>
                  <span className="tnum text-micro text-muted" data-testid={`count-${c}`}>
                    {news.loading ? "…" : `${counts[c]} ${counts[c] === 1 ? "Update" : "Updates"}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      <section aria-labelledby="cats-title" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="cats-title" className="text-h2 font-bold text-navy">News Categories</h2>
          <button type="button" onClick={() => setSheet(true)} className="inline-flex min-h-11 items-center gap-0.5 text-body font-semibold text-brand">
            See All <ChevronRight aria-hidden size={16} />
          </button>
        </div>
        <ul className="-mx-page flex snap-x gap-2.5 overflow-x-auto px-page pb-1 [scrollbar-width:none]" aria-label="Categories">
          {enabled.map((c) => {
            const Icon = CATEGORY_ICONS[c];
            const on = filter === c;
            return (
              <li key={c} className="shrink-0 snap-start">
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => choose(c)}
                  className={cn("flex h-[104px] w-[92px] flex-col items-center justify-center gap-2 rounded-lg border px-1.5 text-center", on ? "border-brand bg-brand-soft" : "border-line bg-surface shadow-card")}
                >
                  <span aria-hidden className={cn("grid size-10 place-items-center rounded-full", on ? "bg-surface text-brand" : "bg-brand-soft text-brand")}>
                    <Icon size={20} />
                  </span>
                  <span className="text-micro font-semibold leading-tight text-navy">{CATEGORY_LABELS[c]}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="latest-title" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="latest-title" className="text-h2 font-bold text-navy">Latest News</h2>
          <span className="text-caption text-muted">Most Recent</span>
        </div>

        {statusInfo?.kind === "stale" && news.asOf && (
          <p role="status" className="flex items-start gap-2 rounded-md bg-tint p-3 text-caption text-navy" data-testid="stale-note">
            <CloudOff aria-hidden size={16} className="mt-0.5 shrink-0 text-muted" />
            Showing saved news from {timeAgo(statusInfo.since, news.asOf)}. We&apos;ll refresh when you&apos;re back online.
          </p>
        )}

        {news.loading ? (
          <ul aria-busy="true" aria-label="Loading news" className="space-y-2.5">
            {[0, 1, 2].map((i) => (
              <li key={i} className="h-[112px] animate-pulse rounded-lg bg-tint" />
            ))}
          </ul>
        ) : visible.length > 0 ? (
          <>
            <ul className="space-y-2.5" aria-label="Latest news">
              {visible.slice(0, showing).map((a) => (
                <ArticleRow key={a.id} article={a} now={news.asOf} />
              ))}
            </ul>
            {visible.length > showing && (
              <Button variant="secondary" size="md" className="w-full" onClick={() => setShowing((n) => n + PAGE)}>
                Show more
              </Button>
            )}
          </>
        ) : (
          <Empty
            title={statusInfo?.kind === "unavailable" ? "No news available" : "No updates here yet"}
            body={statusInfo?.kind === "unavailable" ? "We couldn't load today's news. Check your connection and try again." : "Nothing new in this category right now. Check back soon."}
            action={statusInfo?.kind === "unavailable" ? <Button variant="secondary" size="md" leadingIcon={<RefreshCw size={16} />} onClick={news.retry}>Try again</Button> : filter ? <Button variant="secondary" size="md" onClick={() => setPicked(null)}>Show all news</Button> : null}
          />
        )}
      </section>

      <Sheet open={sheet} onClose={() => setSheet(false)} title="All categories" description="Choose what appears in your feed. At least one stays on.">
        <ul className="space-y-2">
          {NEWS_CATEGORIES.map((c) => {
            const Icon = CATEGORY_ICONS[c];
            const on = data.newsPreferences[c];
            const last = on && enabled.length === 1;
            return (
              <li key={c} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-2.5 pl-3.5">
                <Icon aria-hidden size={20} className="shrink-0 text-brand" />
                <span id={`cat-${c}`} className="min-w-0 flex-1 text-body font-semibold text-navy">{CATEGORY_LABELS[c]}</span>
                <Switch checked={on} disabled={last} aria-labelledby={`cat-${c}`} onChange={(v) => appStore.getState().setNewsPreference(c, v)} />
              </li>
            );
          })}
        </ul>
      </Sheet>
    </div>
  );
}

/** Spec 7.15: minimal, soft blue, positive. Never reads like an error. */
function Empty({ title, body, action }: { title: string; body: string; action: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-line bg-surface px-6 py-10 text-center shadow-card" data-testid="news-empty">
      <span aria-hidden className="grid size-16 place-items-center rounded-full bg-brand-soft text-brand">
        <Newspaper size={28} />
      </span>
      <h3 className="text-h3 font-bold text-navy">{title}</h3>
      <p className="max-w-[18rem] text-body text-muted">{body}</p>
      {action}
    </div>
  );
}
