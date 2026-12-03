"use client";

import { useState } from "react";
import { CodeXml, Dumbbell, Newspaper, ShieldCheck } from "lucide-react";
import { Chip } from "@/components/ui/chip";
import { DatePill } from "@/components/shared/date-pill";
import { HabitCard } from "@/components/shared/habit-card";

const HABITS = [
  { id: "cyber", icon: ShieldCheck, title: "Cybersecurity", tagline: "Learn • Build • Stay Curious" },
  { id: "dsa", icon: CodeXml, title: "DSA", tagline: "Practice • Improve • Grow" },
  { id: "workout", icon: Dumbbell, title: "Workout", tagline: "Healthy Body • Better Mind" },
  { id: "news", icon: Newspaper, title: "Tech News", tagline: "Stay Informed • Stay Ahead" },
] as const;

/** Mirrors the Home reference: three done, Workout still open. */
export function DemoHabits() {
  const [done, setDone] = useState<Record<string, boolean>>({ cyber: true, dsa: true, workout: false, news: true });
  return (
    <div className="flex flex-col gap-2.5">
      {HABITS.map((h) => (
        <HabitCard
          key={h.id}
          icon={h.icon}
          title={h.title}
          tagline={h.tagline}
          done={done[h.id]}
          onToggle={() => setDone((d) => ({ ...d, [h.id]: !d[h.id] }))}
        />
      ))}
    </div>
  );
}

const REASONS = ["Family Event", "Exam", "Travel", "Illness", "Other"] as const;

export function DemoChips() {
  const [reason, setReason] = useState<(typeof REASONS)[number]>("Family Event");
  return (
    <div role="radiogroup" aria-label="Reason" className="flex flex-wrap gap-2.5">
      {REASONS.map((r) => (
        <Chip key={r} selected={reason === r} onSelect={() => setReason(r)}>
          {r}
        </Chip>
      ))}
    </div>
  );
}

const WEEK = [
  { weekday: "Mon", day: 15, label: "Monday 15" },
  { weekday: "Tue", day: 16, label: "Tuesday 16" },
  { weekday: "Wed", day: 17, label: "Wednesday 17" },
  { weekday: "Thu", day: 18, label: "Thursday 18" },
  { weekday: "Fri", day: 19, label: "Friday 19" },
  { weekday: "Sat", day: 20, label: "Saturday 20" },
  { weekday: "Sun", day: 21, label: "Sunday 21" },
] as const;

export function DemoDates() {
  const [sel, setSel] = useState(18);
  return (
    <div className="flex gap-1.5">
      {WEEK.map((d) => (
        <DatePill key={d.day} {...d} selected={sel === d.day} onSelect={() => setSel(d.day)} />
      ))}
    </div>
  );
}
