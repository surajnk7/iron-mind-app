import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

/** Soft blue mountain with a flag: the hero and the "bigger challenges" banner. Original artwork, decorative. */
export function MountainArt({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 180 120" className={cn("pointer-events-none", className)}>
      <defs>
        <linearGradient id="mt-a" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8db6fa" />
          <stop offset="1" stopColor="#cfe0fd" />
        </linearGradient>
        <linearGradient id="mt-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5f9af5" />
          <stop offset="1" stopColor="#b6d0fc" />
        </linearGradient>
      </defs>
      <path d="M0 120 L48 62 L74 88 L112 28 L180 120Z" fill="url(#mt-a)" opacity="0.85" />
      <path d="M40 120 L96 52 L132 96 L150 76 L180 120Z" fill="url(#mt-b)" opacity="0.9" />
      <path d="M112 28 L102 46 L110 42 L116 50 L122 42 L130 46Z" fill="#fff" opacity="0.85" />
      <path d="M112 28 V8" stroke="#1b62ee" strokeWidth="2" strokeLinecap="round" />
      <path d="M112 8 L128 14 L112 20Z" fill="#1b62ee" />
    </svg>
  );
}

/** The round "200 / 365 / 1000" badge on the list: the number between two chevrons, as in the reference. */
export function TierMedallion({ tier, muted = false, className }: { tier: number; muted?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("relative grid size-14 shrink-0 place-items-center rounded-full", muted ? "bg-brand-soft/70" : "bg-brand-soft", className)}>
      <ChevronDown size={14} strokeWidth={3} className={cn("absolute top-1.5", muted ? "text-brand/35" : "text-brand/60")} />
      <span className={cn("tnum font-extrabold text-navy", tier >= 1000 ? "text-body" : "text-h3", muted && "text-navy/70")}>{tier}</span>
      <ChevronUp size={14} strokeWidth={3} className={cn("absolute bottom-1.5", muted ? "text-brand/35" : "text-brand/60")} />
    </span>
  );
}
