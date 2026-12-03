"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { CATEGORY_LABELS, timeAgo, type Article } from "@/services/news";
import { CATEGORY_ICONS } from "./category-icons";

/** One article: picture (or a category tile), category, headline, source and age. Opens the original in a new tab. */
export function ArticleRow({ article, now }: { article: Article; now: Date | null }) {
  const [broken, setBroken] = useState(false);
  const Icon = CATEGORY_ICONS[article.category];
  const showImage = article.image !== null && !broken;
  return (
    <li>
      <a
        href={article.url}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="article"
        className="flex items-center gap-3.5 rounded-lg border border-line bg-surface p-3 shadow-card transition-colors hover:bg-brand-wash"
      >
        <span aria-hidden className="grid size-[88px] shrink-0 place-items-center overflow-hidden rounded-md bg-brand-soft text-brand">
          {showImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- third-party article pictures: sizes and hosts are unknown, so Next's optimiser can't be used
            <img src={article.image ?? ""} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="size-full object-cover" />
          ) : (
            <Icon size={30} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="inline-flex h-6 items-center rounded-full bg-brand-soft px-2.5 text-micro font-semibold text-brand">{CATEGORY_LABELS[article.category]}</span>
          <span className="mt-1 line-clamp-2 block text-h3 font-bold text-navy">{article.title}</span>
          <span className="mt-1 block truncate text-caption text-muted">
            {article.source}
            {now && <> • {timeAgo(article.publishedAt, now)}</>}
          </span>
        </span>
        <ChevronRight aria-hidden size={18} className="shrink-0 text-muted" />
        <span className="sr-only">(opens the article in a new tab)</span>
      </a>
    </li>
  );
}
