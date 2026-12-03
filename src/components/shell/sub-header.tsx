import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/** Header for a screen one level below another (reference: "‹ Settings"). The back link is a real link, so it works with no history. */
export function SubHeader({ title, subtitle, backHref = "/settings", backLabel = "Settings" }: { title: string; subtitle?: string; backHref?: string; backLabel?: string }) {
  return (
    <header className="mb-6">
      <Link href={backHref} aria-label={`Back to ${backLabel}`} className="-ml-2 inline-flex h-11 items-center gap-1 rounded-full pl-1 pr-3 text-body font-semibold text-brand hover:bg-brand-soft">
        <ChevronLeft aria-hidden size={22} />
        {backLabel}
      </Link>
      <h1 className="mt-2 text-h1 font-extrabold text-navy">{title}</h1>
      {subtitle && <p className="mt-1 text-body text-muted">{subtitle}</p>}
    </header>
  );
}
