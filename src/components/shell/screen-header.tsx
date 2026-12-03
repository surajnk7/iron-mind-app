import Link from "next/link";
import { Settings } from "lucide-react";

export function ScreenHeader({ title, subtitle, settingsLink = true }: { title: string; subtitle?: string; settingsLink?: boolean }) {
  return (
    <header className="mb-6 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-h1 font-extrabold text-navy">{title}</h1>
        {subtitle && <p className="mt-1 text-body text-muted">{subtitle}</p>}
      </div>
      {settingsLink && (
        <Link href="/settings" aria-label="Settings" className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-tint">
          <Settings size={22} />
        </Link>
      )}
    </header>
  );
}
