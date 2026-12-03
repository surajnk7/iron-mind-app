import {
  BookOpen,
  Brain,
  CodeXml,
  Dumbbell,
  FlaskConical,
  Heart,
  Languages,
  Laptop,
  Music,
  Newspaper,
  Pencil,
  ShieldCheck,
  Sprout,
  Target,
  type LucideIcon,
} from "lucide-react";
import type { HabitIcon } from "@/storage/schema";

/** Stored icon name -> Lucide component (Phase 0 decision D2: Lucide, blue theme). */
export const HABIT_ICON_COMPONENTS: Record<HabitIcon, LucideIcon> = {
  shield: ShieldCheck,
  code: CodeXml,
  dumbbell: Dumbbell,
  newspaper: Newspaper,
  "book-open": BookOpen,
  languages: Languages,
  brain: Brain,
  laptop: Laptop,
  pencil: Pencil,
  target: Target,
  heart: Heart,
  "flask-conical": FlaskConical,
  music: Music,
  sprout: Sprout,
};

/** Spoken names for the icon picker. */
export const HABIT_ICON_LABELS: Record<HabitIcon, string> = {
  shield: "Shield",
  code: "Code",
  dumbbell: "Dumbbell",
  newspaper: "News",
  "book-open": "Book",
  languages: "Languages",
  brain: "Brain",
  laptop: "Laptop",
  pencil: "Pencil",
  target: "Target",
  heart: "Heart",
  "flask-conical": "Science",
  music: "Music",
  sprout: "Growth",
};
