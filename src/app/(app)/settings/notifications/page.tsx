import type { Metadata } from "next";
import { SubHeader } from "@/components/shell/sub-header";
import { NotificationSettings } from "@/features/settings/notification-settings";
import { RequireProfile } from "@/features/settings/require-profile";
export const metadata: Metadata = { title: "Notifications" };

export default function Page() {
  return (
    <>
      <SubHeader title="Notifications" subtitle="Gentle reminders to keep your streak alive." />
      <RequireProfile>
        <NotificationSettings />
      </RequireProfile>
    </>
  );
}
