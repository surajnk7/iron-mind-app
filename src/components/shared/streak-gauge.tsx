import Image from "next/image";
import { arcPath, GAUGE, gaugeFraction } from "./gauge-math";

/**
 * The Home focal point: a blue arch that fills as the challenge progresses, with the flame, the
 * current streak and its label in the middle. Decorative SVG; the numbers are real text so
 * screen readers get "24 day streak, 24 of 100".
 */
export function StreakGauge({ streak, progress, max, label = "Day Streak" }: { streak: number; progress: number; max: number; label?: string }) {
  const f = gaugeFraction(progress, max);
  const full = arcPath(1);
  const fill = arcPath(f);
  const { w, h } = GAUGE.size;
  const stroke = GAUGE.stroke;
  return (
    <div
      role="progressbar"
      aria-label="Challenge progress"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(progress, max)}
      aria-valuetext={`${streak} day streak, ${progress} of ${max} days`}
      className="relative mx-auto w-full max-w-[260px]"
      style={{ aspectRatio: `${w} / ${h}` }}
    >
      <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <linearGradient id="gauge-fill" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#1b62ee" />
            <stop offset="1" stopColor="#6aa0f8" />
          </linearGradient>
        </defs>
        <path d={full} fill="none" stroke="var(--color-brand-soft)" strokeWidth={stroke} strokeLinecap="round" />
        {fill && <path d={fill} fill="none" stroke="url(#gauge-fill)" strokeWidth={stroke} strokeLinecap="round" className="transition-[stroke-dasharray] duration-500" />}
      </svg>
      <div className="absolute inset-x-0 top-[22%] flex flex-col items-center">
        <Image src="/art/brand/flame.svg" alt="" width={26} height={34} unoptimized className="h-[26px] w-auto" />
        <span className="tnum text-numeral font-extrabold text-navy">{streak}</span>
        <span className="-mt-0.5 text-h3 font-bold text-navy">{label}</span>
      </div>
    </div>
  );
}
