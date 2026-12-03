"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, Share2, Trophy } from "lucide-react";
import { LazyMotion, MotionConfig, domAnimation, m } from "framer-motion";
import { Button } from "@/components/ui/button";
import { restoreFocus } from "@/lib/focus";
import { Confetti } from "./confetti";
import { Checkpoints, Hero, ProgressBar, StatsRow } from "./celebration-parts";
import type { CelebrationView, DayCompleteView, MilestoneView } from "./view-model";

export interface ScreenActions {
  /** Close (Continue / Later / Esc). Marks the celebration as seen. */
  onContinue(): void;
  /** Start the next challenge, then close. Returns false when it could not be started. */
  onStartChallenge(tier: number): boolean;
}

const rise = (delay: number) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, delay, ease: "easeOut" as const } });

function Sparkle({ className, color }: { className: string; color: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill={color}>
      <path d="M12 0c.8 6.2 5.8 11.2 12 12-6.2.8-11.2 5.8-12 12-.8-6.2-5.8-11.2-12-12C6.2 11.2 11.2 6.2 12 0z" />
    </svg>
  );
}

/** Soft hills behind the Day Complete content, as in the reference. */
function Hills() {
  return (
    <svg aria-hidden viewBox="0 0 430 220" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 -z-10 h-44 w-full">
      <path d="M0 120 C60 70 110 80 170 105 C230 130 280 60 340 70 C380 77 410 100 430 90 L430 220 L0 220Z" fill="var(--color-brand-soft)" opacity="0.7" />
      <path d="M0 160 C70 120 130 150 200 140 C270 130 340 100 430 140 L430 220 L0 220Z" fill="var(--color-brand-soft)" />
    </svg>
  );
}

function DayComplete({ view, actions }: { view: DayCompleteView; actions: ScreenActions }) {
  return (
    <div className="relative isolate flex min-h-full flex-col items-center overflow-hidden px-page pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(48px,env(safe-area-inset-top))] text-center">
      <Hills />
      <div className="relative grid size-56 place-items-center">
        <div aria-hidden className="absolute size-44 rounded-full bg-gold-soft/40" />
        <Sparkle className="absolute left-3 top-24 size-5" color="#1b62ee" />
        <Sparkle className="absolute right-4 top-6 size-6" color="#e9a21f" />
        <Sparkle className="absolute bottom-10 right-2 size-4" color="#1b62ee" />
        <Sparkle className="absolute right-0 top-28 size-4" color="#ffe08a" />
        <m.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [1, 1.1, 1], opacity: 1 }} transition={{ scale: { duration: 0.9, delay: 0.2 }, opacity: { duration: 0.2 } }}>
          <Image src="/art/icons/fire-192.webp" alt="" width={120} height={120} priority />
        </m.div>
      </div>
      <m.h1 id="celebration-title" className="mt-6 text-h1 font-extrabold text-navy" {...rise(0.2)}>
        {view.title}
      </m.h1>
      <m.p className="mt-2 max-w-[18rem] text-h3 text-muted" {...rise(0.3)}>
        {view.message}
      </m.p>
      <m.div className="mt-6 flex w-full items-center justify-center gap-4 rounded-lg border border-line bg-tint px-5 py-4" {...rise(0.4)}>
        <Image src="/art/brand/flame.svg" alt="" width={24} height={31} unoptimized />
        <div className="text-left">
          <p className="text-caption text-muted">Current Streak</p>
          <p className="tnum text-h1 font-extrabold text-brand">{view.streak === 1 ? "1 Day" : `${view.streak} Days`}</p>
        </div>
      </m.div>
      <m.p className="mt-6 max-w-[16rem] text-body text-muted" {...rise(0.5)}>
        {view.footnote}
      </m.p>
      <div className="mt-auto w-full pt-8">
        <Button data-autofocus className="w-full" trailingIcon={<ArrowRight aria-hidden size={18} />} onClick={actions.onContinue}>
          Continue
        </Button>
      </div>
    </div>
  );
}

function ShareButton({ text, className }: { text: string; className?: string }) {
  const [note, setNote] = useState<string | null>(null);
  async function share() {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        setNote("Copied to clipboard");
      } else setNote("Sharing isn’t available on this device");
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setNote("Couldn’t share");
    }
  }
  return (
    <>
      <Button variant="secondary" size="md" className={className} leadingIcon={<Share2 aria-hidden size={16} />} onClick={share}>
        Share Achievement
      </Button>
      {note && (
        <p role="status" className="text-center text-caption text-muted">
          {note}
        </p>
      )}
    </>
  );
}

function Milestone({ view, actions }: { view: MilestoneView; actions: ScreenActions }) {
  const [error, setError] = useState(false);
  const next = view.nextChallenge;
  return (
    <div className="relative isolate flex min-h-full flex-col items-center overflow-hidden px-page pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(32px,env(safe-area-inset-top))] text-center">
      {view.animated && <Confetti seed={view.day} count={view.challengeCompleted ? 48 : 32} />}
      <Hero kind={view.hero} animated={view.animated} progress={view.progress} />
      <m.h1 id="celebration-title" className="mt-2 text-display font-extrabold text-brand" {...rise(0.15)}>
        {view.headline}
      </m.h1>
      <m.p className="text-h2 font-bold text-navy" {...rise(0.22)}>
        {view.subtitle}
      </m.p>
      <m.p className="mt-2 max-w-[19rem] text-body text-muted" {...rise(0.3)}>
        {view.message}
      </m.p>
      <m.div className="mt-4 w-full space-y-3" {...rise(0.38)}>
        <StatsRow stats={view.stats} />
      </m.div>
      <m.div className="mt-3 flex w-full flex-col items-center" {...rise(0.46)}>
        <Image src={view.badge} alt={`${view.title} badge`} width={190} height={174} unoptimized />
      </m.div>
      <m.div className="mt-3 w-full" {...rise(0.54)}>
        {view.challengeCompleted && view.progress ? <ProgressBar value={view.progress.value} max={view.progress.max} /> : <Checkpoints items={view.checkpoints} />}
      </m.div>
      <m.div className="mt-6 flex w-full flex-col gap-2.5" {...rise(0.6)}>
        {error && (
          <p role="alert" className="rounded-md bg-danger-soft p-3 text-caption text-navy">
            Couldn’t start the {next?.label}. You can start it from the Challenge tab.
          </p>
        )}
        {next ? (
          <>
            <Button
              data-autofocus
              leadingIcon={<Trophy aria-hidden size={18} />}
              trailingIcon={<ArrowRight aria-hidden size={18} />}
              onClick={() => {
                if (actions.onStartChallenge(next.tier)) return;
                setError(true);
              }}
            >
              Start {next.label}
            </Button>
            <Button variant="secondary" size="md" onClick={actions.onContinue}>
              Later
            </Button>
            <ShareButton text={view.shareText} className="border-transparent bg-transparent" />
          </>
        ) : (
          <>
            <Button data-autofocus trailingIcon={<ArrowRight aria-hidden size={18} />} onClick={actions.onContinue}>
              Continue Journey
            </Button>
            <ShareButton text={view.shareText} />
          </>
        )}
      </m.div>
    </div>
  );
}

/** Full-screen modal shell (native <dialog>: focus trapped, background inert, Esc = Continue). */
export function CelebrationScreen({ view, actions }: { view: CelebrationView; actions: ScreenActions }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const back = document.activeElement;
    if (!el.open) {
      el.showModal();
      // The primary action gets focus (Enter continues); the dialog's name is announced with it.
      el.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    // The screen is removed rather than closed, so the browser won't put focus back: do it here.
    return () => {
      restoreFocus(back);
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="celebration-title"
      onCancel={(e) => {
        e.preventDefault();
        actions.onContinue();
      }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden bg-navy/45 p-0 text-navy backdrop:bg-transparent"
    >
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user">
          <div className="mx-auto h-full max-w-app overflow-y-auto bg-gradient-to-b from-white via-canvas to-brand-wash" data-testid={`celebration-${view.kind}`}>
            {view.kind === "day-complete" ? <DayComplete view={view} actions={actions} /> : <Milestone view={view} actions={actions} />}
          </div>
        </MotionConfig>
      </LazyMotion>
    </dialog>
  );
}
