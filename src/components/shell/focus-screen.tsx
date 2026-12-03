"use client";

import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { OnboardingGate } from "@/state/app-bootstrap";

/**
 * Full-screen task (Restore, Pause): no tab bar, a close button, one thing to do.
 * Close goes back where the person came from, or Home when there is no history (a deep link).
 */
export function FocusScreen({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  return (
    <div className="mx-auto min-h-dvh w-full max-w-app bg-canvas px-page pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(16px,env(safe-area-inset-top))] sm:border-x sm:border-line">
      <OnboardingGate />
      <button type="button" aria-label="Close" onClick={() => (window.history.length > 1 ? router.back() : router.replace("/"))} className="-ml-2 grid size-11 place-items-center rounded-full text-navy hover:bg-tint">
        <X size={24} />
      </button>
      <main className="flex min-h-[calc(100dvh-5rem)] flex-col">{children}</main>
    </div>
  );
}

export function useGoBack() {
  const router = useRouter();
  return () => (window.history.length > 1 ? router.back() : router.replace("/"));
}
