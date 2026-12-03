import type { Metadata } from "next";
import { ScreenHeader } from "@/components/shell/screen-header";
import { SettingsHub } from "@/features/settings/settings-hub";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <ScreenHeader title="Settings" subtitle="Your data stays on this device." settingsLink={false} />
      <SettingsHub />
    </>
  );
}
