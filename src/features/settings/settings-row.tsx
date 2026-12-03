import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { IconCircle } from "@/components/ui/icon-circle";

/** One row of the Settings list: icon, title, optional one-line status, chevron. */
export function SettingsRow({ href, icon, title, sub, testId }: { href: string; icon: LucideIcon; title: string; sub?: React.ReactNode; testId?: string }) {
  return (
    <li>
      <Link href={href} data-testid={testId} className="flex min-h-[64px] items-center gap-3.5 rounded-lg border border-line bg-surface p-3.5 shadow-card transition-colors hover:bg-brand-wash">
        <IconCircle icon={icon} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block text-h3 font-bold text-navy">{title}</span>
          {sub && <span className="block truncate text-caption text-muted">{sub}</span>}
        </span>
        <ChevronRight aria-hidden size={20} className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}
