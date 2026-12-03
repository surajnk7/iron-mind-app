import type { Metadata } from "next";
import { PauseScreen } from "@/features/recovery/pause-screen";

export const metadata: Metadata = { title: "Pause Challenge" };

export default function PausePage() {
  return <PauseScreen />;
}
