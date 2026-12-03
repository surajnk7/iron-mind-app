import type { Metadata } from "next";
import { SubHeader } from "@/components/shell/sub-header";
import { ProfileSettings } from "@/features/settings/profile-settings";
import { RequireProfile } from "@/features/settings/require-profile";
export const metadata: Metadata = { title: "Profile" };

export default function Page() {
  return (
    <>
      <SubHeader title="Profile" subtitle="How Iron Mind greets you." />
      <RequireProfile>
        <ProfileSettings />
      </RequireProfile>
    </>
  );
}
