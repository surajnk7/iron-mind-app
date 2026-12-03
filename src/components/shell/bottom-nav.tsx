"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartNoAxesColumn, Flame, House, Newspaper, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface Tab {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Nested routes (e.g. /challenge/current) keep their parent tab active. */
  isActive: (pathname: string) => boolean;
}

export const TABS: readonly Tab[] = [
  { href: "/", label: "Home", icon: House, isActive: (p) => p === "/" },
  { href: "/challenge", label: "Challenge", icon: Flame, isActive: (p) => p.startsWith("/challenge") },
  { href: "/news", label: "News", icon: Newspaper, isActive: (p) => p.startsWith("/news") },
  { href: "/journey", label: "Journey", icon: ChartNoAxesColumn, isActive: (p) => p.startsWith("/journey") },
];

/** Presentational bar (also used, un-fixed, by the style guide). */
export function BottomNavView({ pathname, className }: { pathname: string; className?: string }) {
  return (
    <nav aria-label="Main" className={className}>
      <ul className="grid grid-cols-4 rounded-xl border border-line bg-surface p-1.5 shadow-float">
        {TABS.map(({ href, label, icon: Icon, isActive }) => {
          const active = isActive(pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className="flex h-[60px] flex-col items-center justify-center gap-1 rounded-lg"
              >
                <span
                  className={cn(
                    "grid h-8 w-14 place-items-center rounded-full transition-colors duration-[var(--duration-base)] ease-out-soft",
                    active ? "bg-brand-soft text-brand" : "text-muted",
                  )}
                >
                  <Icon size={22} strokeWidth={active ? 2.4 : 2} aria-hidden />
                </span>
                <span className={cn("text-micro max-text-nav", active ? "font-bold text-brand" : "font-semibold text-muted")}>
                  {label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Floating bottom navigation, constrained to the phone column. */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <BottomNavView
      pathname={pathname}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-app px-3 pb-[max(12px,env(safe-area-inset-bottom))]"
    />
  );
}
