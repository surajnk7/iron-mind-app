import type { Metadata } from "next";
import { SubHeader } from "@/components/shell/sub-header";
import { LocationSettings } from "@/features/settings/location-settings";
import { RequireProfile } from "@/features/settings/require-profile";
export const metadata: Metadata = { title: "Location & Weather" };

export default function Page() {
  return (
    <>
      <SubHeader title="Location & Weather" subtitle="Shows your city and today's weather on Home." />
      <RequireProfile>
        <LocationSettings />
      </RequireProfile>
    </>
  );
}
