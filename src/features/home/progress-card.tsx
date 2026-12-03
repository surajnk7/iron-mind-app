import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StreakGauge } from "@/components/shared/streak-gauge";
import type { HomeView } from "./view-model";

/** Gauge + percentage + the day's quote. Streak is the hero; challenge progress is the arc. */
export function ProgressCard({ view }: { view: HomeView }) {
  const { gauge } = view;
  return (
    <Card pad="md" className="space-y-4">
      <div className="relative">
        <StreakGauge streak={view.streak} progress={gauge.value} max={gauge.max} />
        <div className="absolute right-0 top-2 rounded-md bg-tint px-3 py-2 text-center">
          <p className="tnum text-h3 font-extrabold leading-none text-navy">{gauge.percent}%</p>
          <p className="mt-0.5 text-caption text-muted">Complete</p>
        </div>
      </div>
      <p className="-mt-3 text-center text-body text-muted">
        <span className="tnum">{gauge.value}</span> / <span className="tnum">{gauge.max}</span>
        {!gauge.challengeActive && gauge.offeredTier !== null && (
          <>
            {" · "}
            <Link href="/challenge" className="font-bold text-brand underline-offset-2 hover:underline">
              Start the {gauge.offeredTier} Day Challenge
            </Link>
          </>
        )}
      </p>
      <Link href="/journey" className="flex items-center justify-between gap-3 rounded-md bg-tint p-4 text-body text-navy">
        <span>&ldquo;{view.quote}&rdquo;</span>
        <ArrowRight aria-hidden size={18} className="shrink-0 text-brand" />
        <span className="sr-only">Open your journey</span>
      </Link>
    </Card>
  );
}
