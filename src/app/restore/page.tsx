import type { Metadata } from "next";
import { RestoreScreen } from "@/features/recovery/restore-screen";

export const metadata: Metadata = { title: "Restore Streak" };

export default function RestorePage() {
  return <RestoreScreen />;
}
