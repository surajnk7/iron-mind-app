"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell, Check, MapPin, Plus, Trophy, X } from "lucide-react";
import { HABIT_ICON_COMPONENTS } from "@/components/shared/habit-icons";
import { IconPicker } from "@/components/shared/icon-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CheckCircle } from "@/components/ui/check-circle";
import { IconCircle } from "@/components/ui/icon-circle";
import { cn } from "@/lib/utils";
import { appStore, useApp } from "@/state/app-store";
import type { HabitIcon } from "@/storage/schema";
import { NAME_MAX } from "@/storage/mutations";
import { PlacePicker } from "./place-picker";
import {
  addCustomHabit,
  canContinue,
  cleanName,
  initialForm,
  removeCustomHabit,
  selectedHabits,
  STEPS,
  toggleHabitChoice,
  toOnboardingInput,
  type OnboardingForm,
  type StepId,
} from "./model";

const COPY: Record<StepId, { title: string; sub: string }> = {
  welcome: { title: "Welcome to Iron Mind", sub: "Build consistency. Show up every day." },
  name: { title: "What should we call you?", sub: "Your name appears in your daily greeting." },
  notifications: { title: "Enable notifications?", sub: "A gentle reminder each day to keep your streak alive." },
  location: { title: "Enable location & weather?", sub: "See your city and the weather on your Home screen. Optional." },
  habits: { title: "Choose your habits", sub: "You need at least 2. A day counts when you complete half of them (never fewer than 2)." },
  challenge: { title: "Start the 100 Day Challenge?", sub: "Build a 100-day streak. Finish it and the next challenge unlocks." },
  ready: { title: "You're all set", sub: "" },
};

export function OnboardingFlow() {
  const router = useRouter();
  const status = useApp((s) => s.status);
  const hasUser = useApp((s) => s.data.user !== null);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<OnboardingForm>(initialForm);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = STEPS[step];

  // Someone who is already set up (or just finished) belongs on Home.
  useEffect(() => {
    if (status === "ready" && hasUser) router.replace("/");
  }, [status, hasUser, router]);

  // Move focus to the new step's heading, so keyboard and screen-reader users land at the top.
  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  const patch = (p: Partial<OnboardingForm>) => setForm((f) => ({ ...f, ...p }));
  const go = (n: number) => {
    setNotice(null);
    setError(null);
    setStep(Math.max(0, Math.min(STEPS.length - 1, n)));
  };
  const next = () => canContinue(id, form) && go(step + 1);

  const askNotifications = async () => {
    if (typeof Notification === "undefined") {
      patch({ notifications: false });
      setNotice("This browser doesn't support notifications here. You can still use Iron Mind every day.");
      return;
    }
    const result = await Notification.requestPermission();
    patch({ notifications: result === "granted" });
    if (result === "granted") go(step + 1);
    else setNotice("Notifications are blocked in your browser settings. You can turn them on later.");
  };

  const finish = () => {
    setBusy(true);
    setError(null);
    const res = appStore.getState().completeOnboarding(toOnboardingInput(form));
    setBusy(false);
    if (res.ok) router.replace("/");
    else setError(res.code === "save-failed" ? "Couldn't save on this device. Check that storage isn't full or blocked, then try again." : "Something in your setup isn't valid. Go back and check your name and habits.");
  };

  if (status === "loading" || (status === "ready" && hasUser)) return <div aria-busy="true" className="min-h-dvh" />;
  if (status !== "ready") return <StuckNotice />;

  const copy = COPY[id];
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-app flex-col bg-canvas px-page pb-[max(20px,env(safe-area-inset-bottom))] pt-[max(16px,env(safe-area-inset-top))] sm:border-x sm:border-line">
      <div className="flex h-11 items-center justify-between">
        {step > 0 ? (
          <button type="button" onClick={() => go(step - 1)} aria-label="Back" className="-ml-2 grid size-11 place-items-center rounded-full text-navy hover:bg-tint">
            <ArrowLeft size={22} />
          </button>
        ) : (
          <span />
        )}
        {step > 0 && (
          <div role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-valuetext={`Step ${step + 1} of ${STEPS.length}`} className="flex gap-1.5">
            {STEPS.map((s, i) => (
              <span key={s} aria-hidden className={cn("h-1.5 rounded-full transition-all duration-[var(--duration-base)]", i === step ? "w-6 bg-brand" : i < step ? "w-1.5 bg-brand" : "w-1.5 bg-line-strong")} />
            ))}
          </div>
        )}
        <span className="size-11" />
      </div>

      <form
        className="flex flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (id === "ready") finish();
          else if (id !== "notifications") next();
        }}
      >
        <div className="flex-1 pb-6 pt-4">
          {id === "welcome" && <WelcomeArt />}
          {id === "notifications" && <IconCircle icon={Bell} size="lg" className="mb-5" />}
          {id === "location" && <IconCircle icon={MapPin} size="lg" className="mb-5" />}
          {id === "challenge" && <ChallengeArt />}
          <h1 ref={headingRef} tabIndex={-1} className={cn("text-h1 font-extrabold text-navy outline-none", id === "welcome" && "text-center")}>
            {id === "ready" ? `You're all set, ${cleanName(form.name)}` : copy.title}
          </h1>
          {id !== "ready" && <p className={cn("mt-2 text-body text-muted", id === "welcome" && "text-center")}>{copy.sub}</p>}

          <div className="mt-6">
            {id === "name" && <NameStep form={form} patch={patch} />}
            {id === "notifications" && notice && <p role="status" className="rounded-md bg-tint p-3 text-caption text-navy">{notice}</p>}
            {id === "location" && <PlacePicker value={form.place} onChange={(place) => patch({ place })} />}
            {id === "habits" && <HabitsStep form={form} setForm={setForm} />}
            {id === "challenge" && <ChallengeStep form={form} patch={patch} />}
            {id === "ready" && <ReadySummary form={form} />}
          </div>
          {error && <p role="alert" className="mt-4 rounded-md bg-danger-soft p-3 text-caption text-navy">{error}</p>}
        </div>

        <footer className="grid gap-2">
          {id === "welcome" && (
            <>
              <Button type="button" onClick={() => go(1)}>Get started</Button>
              <Button asChild variant="ghost" size="md">
                <Link href="/settings">Restore from a backup</Link>
              </Button>
            </>
          )}
          {id === "notifications" && (
            <>
              {notice ? (
                <Button type="button" onClick={() => go(step + 1)}>Continue</Button>
              ) : (
                <>
                  <Button type="button" onClick={() => void askNotifications()}>Enable notifications</Button>
                  <Button type="button" variant="ghost" size="md" onClick={() => go(step + 1)}>Not now</Button>
                </>
              )}
            </>
          )}
          {id === "location" && (
            <>
              <Button type="submit">{form.place ? "Continue" : "Continue without weather"}</Button>
              {!form.place && <p className="text-center text-caption text-muted">You can add a place later in Settings.</p>}
            </>
          )}
          {(id === "name" || id === "habits") && (
            <>
              <Button type="submit" disabled={!canContinue(id, form)}>Continue</Button>
              {id === "habits" && !canContinue(id, form) && (
                <p role="status" className="text-center text-caption text-muted">Pick at least 2 habits to continue.</p>
              )}
            </>
          )}
          {id === "challenge" && (
            <Button type="submit" disabled={!canContinue(id, form)}>Continue</Button>
          )}
          {id === "ready" && (
            <Button type="submit" disabled={busy}>Go to Home</Button>
          )}
        </footer>
      </form>
    </main>
  );
}

function StuckNotice() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-app flex-col justify-center gap-4 px-page text-navy">
      <h1 className="text-h1 font-extrabold">Can&apos;t set up here</h1>
      <p className="text-body text-muted">Iron Mind couldn&apos;t read or save data in this browser. If you have a backup, you can restore it from Settings.</p>
      <Button asChild variant="secondary" size="md"><Link href="/settings">Open Settings</Link></Button>
    </main>
  );
}

function WelcomeArt() {
  return (
    <div className="mb-8 mt-6 flex justify-center">
      <Image src="/art/brand/logo-tile-512.webp" alt="" width={132} height={132} priority className="rounded-xl shadow-float" />
    </div>
  );
}

function ChallengeArt() {
  return (
    <div className="mb-5 flex items-end gap-3">
      <Image src="/art/brand/trophy.svg" alt="" width={72} height={80} unoptimized />
      <Image src="/art/brand/flame.svg" alt="" width={44} height={57} unoptimized />
    </div>
  );
}

function NameStep({ form, patch }: { form: OnboardingForm; patch: (p: Partial<OnboardingForm>) => void }) {
  return (
    <div>
      <label htmlFor="name" className="sr-only">Your name</label>
      <input
        id="name"
        value={form.name}
        onChange={(e) => patch({ name: e.target.value })}
        maxLength={NAME_MAX}
        autoComplete="given-name"
        enterKeyHint="next"
        autoFocus
        placeholder="Your first name"
        className="h-14 w-full rounded-lg border border-line-strong bg-surface px-4 text-h3 font-semibold text-navy placeholder:font-normal placeholder:text-muted"
      />
    </div>
  );
}

function HabitsStep({ form, setForm }: { form: OnboardingForm; setForm: React.Dispatch<React.SetStateAction<OnboardingForm>> }) {
  const [draft, setDraft] = useState("");
  const [icon, setIcon] = useState<HabitIcon>("target");
  const [problem, setProblem] = useState<string | null>(null);
  const count = selectedHabits(form).length;

  const add = () => {
    const r = addCustomHabit(form, draft, icon, `custom-${form.habits.length}-${Date.now()}`);
    if (!r.ok) {
      setProblem(r.code === "duplicate" ? "You already have a habit with that name." : r.code === "name-too-long" ? `Keep it under ${NAME_MAX + 1} characters.` : "Type a name for your habit.");
      return;
    }
    setProblem(null);
    setForm(r.form);
    setDraft("");
  };

  return (
    <div className="space-y-5">
      <p className="tnum text-caption font-semibold text-muted" aria-live="polite">{count} selected</p>
      <ul className="flex flex-col gap-2.5">
        {form.habits.map((h) => {
          const Icon = HABIT_ICON_COMPONENTS[h.icon];
          return (
            <li key={h.key} className="flex items-center gap-2">
              <button
                type="button"
                role="checkbox"
                aria-checked={h.selected}
                onClick={() => setForm((f) => toggleHabitChoice(f, h.key))}
                className={cn("flex min-w-0 flex-1 items-center gap-3.5 rounded-lg border border-line p-3.5 text-left", h.selected ? "bg-tint" : "bg-surface shadow-card")}
              >
                <IconCircle icon={Icon} />
                <span className="min-w-0 flex-1 truncate text-h3 font-bold text-navy">{h.name}</span>
                <CheckCircle checked={h.selected} />
              </button>
              {h.custom && (
                <button type="button" aria-label={`Remove ${h.name}`} onClick={() => setForm((f) => removeCustomHabit(f, h.key))} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-tint">
                  <X size={18} />
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <Card tone="wash" pad="md" className="space-y-3">
        <p className="text-h3 font-bold text-navy">Add your own</p>
        <label htmlFor="custom-habit" className="sr-only">Habit name</label>
        <input
          id="custom-habit"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          maxLength={NAME_MAX}
          placeholder="e.g. Reading"
          className="h-12 w-full rounded-full border border-line-strong bg-surface px-4 text-body text-navy placeholder:text-muted"
        />
        <IconPicker value={icon} onChange={setIcon} />
        {problem && <p role="alert" className="text-caption font-semibold text-danger">{problem}</p>}
        <Button type="button" size="sm" variant="secondary" leadingIcon={<Plus size={16} />} onClick={add}>Add habit</Button>
      </Card>
    </div>
  );
}

function ChallengeStep({ form, patch }: { form: OnboardingForm; patch: (p: Partial<OnboardingForm>) => void }) {
  const opt = (value: boolean, title: string, body: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={form.startChallenge === value}
      onClick={() => patch({ startChallenge: value })}
      className={cn("flex w-full items-center gap-3 rounded-lg border p-4 text-left", form.startChallenge === value ? "border-brand bg-brand-wash" : "border-line bg-surface")}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-h3 font-bold text-navy">{title}</span>
        <span className="block text-caption text-muted">{body}</span>
      </span>
      <CheckCircle checked={form.startChallenge === value} />
    </button>
  );
  return (
    <div role="radiogroup" aria-label="100 Day Challenge" className="space-y-2.5">
      {opt(true, "Start now", "Day 1 begins today.")}
      {opt(false, "Later", "Start whenever you're ready. Days you build count toward it.")}
    </div>
  );
}

function ReadySummary({ form }: { form: OnboardingForm }) {
  const rows: [string, string][] = [
    ["Habits", `${selectedHabits(form).length} chosen`],
    ["100 Day Challenge", form.startChallenge ? "Starts today" : "Whenever you're ready"],
    ["Weather", form.place ? form.place.name : "Off"],
    ["Notifications", form.notifications ? "On" : "Off"],
  ];
  return (
    <Card pad="md">
      <p className="mb-2 flex items-center gap-2 text-body text-navy"><Trophy aria-hidden size={18} className="text-brand" /> Day one starts today. Show up, and the rest follows.</p>
      <dl className="divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-body text-muted">{k}</dt>
            <dd className="flex min-w-0 items-center gap-1.5 truncate text-body font-semibold text-navy">
              {(v === "On" || v === "Starts today") && <Check aria-hidden size={14} className="text-brand" />}
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
