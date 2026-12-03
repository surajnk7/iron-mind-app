import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff } from "lucide-react";

export const metadata: Metadata = { title: "Offline" };

/** Shown only when a page that was never saved is opened without a connection. */
export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-app flex-col items-center justify-center gap-4 bg-canvas px-page text-center">
      <span aria-hidden className="grid size-20 place-items-center rounded-full bg-brand-soft text-brand">
        <WifiOff size={32} />
      </span>
      <h1 className="text-h1 font-extrabold text-navy">You&apos;re offline</h1>
      <p className="max-w-[20rem] text-body text-muted">This page isn&apos;t saved on your device yet. Your habits and progress are, so everything else still works.</p>
      <Link href="/" className="inline-flex h-12 items-center rounded-full bg-brand px-6 text-body font-bold text-white shadow-cta">
        Go to Home
      </Link>
    </main>
  );
}
