import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";

/** Label + value tile (Calendar "Your Progress", Journey stats). */
export function StatCard({
  icon,
  tone = "blue",
  label,
  value,
}: {
  icon: LucideIcon;
  tone?: "blue" | "green" | "amber" | "violet";
  label: string;
  value: string;
}) {
  return (
    <Card tone="tint" pad="sm" className="flex items-center gap-2.5">
      <IconCircle icon={icon} tone={tone} size="sm" />
      <div className="min-w-0">
        {/* labels may wrap to two lines ("Total Completed Days"); never truncate data */}
        <p className="text-caption leading-tight text-muted">{label}</p>
        <p className="tnum whitespace-nowrap text-h2 font-extrabold text-navy">{value}</p>
      </div>
    </Card>
  );
}
