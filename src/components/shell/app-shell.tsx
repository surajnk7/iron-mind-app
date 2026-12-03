import { OnboardingGate, StorageBanner } from "@/state/app-bootstrap";
import { BottomNav } from "./bottom-nav";

/**
 * Phone-width column. On wider screens it is centred on a neutral backdrop
 * (decision Q27). Bottom padding reserves room for the floating nav.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mx-auto min-h-dvh w-full max-w-app bg-canvas sm:border-x sm:border-line">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-brand focus:px-4 focus:py-2 focus:font-bold focus:text-white"
      >
        Skip to content
      </a>
      <main
        id="main"
        className="px-page pt-[max(24px,env(safe-area-inset-top))] pb-[calc(var(--spacing-nav)+max(12px,env(safe-area-inset-bottom))+16px)]"
      >
        <OnboardingGate />
        <StorageBanner />
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
