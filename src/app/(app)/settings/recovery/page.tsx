import type { Metadata } from "next";
import { SubHeader } from "@/components/shell/sub-header";
import { RecoveryTools } from "@/features/recovery/recovery-tools";
import { RequireProfile } from "@/features/settings/require-profile";
export const metadata: Metadata = { title: "Recovery Tools" };

export default function Page() {
  return (
    <>
      <SubHeader title="Recovery Tools" subtitle="Restore and pause, once a month each." />
      <RequireProfile>
        <RecoveryTools />
      </RequireProfile>
    </>
  );
}
