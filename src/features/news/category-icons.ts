import { Cloud, CodeXml, Rocket, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import type { NewsCategory } from "@/services/news";

export const CATEGORY_ICONS: Record<NewsCategory, LucideIcon> = {
  AI: Sparkles,
  Cybersecurity: ShieldCheck,
  Programming: CodeXml,
  Cloud: Cloud,
  Startups: Rocket,
};
