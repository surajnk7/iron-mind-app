import type { Metadata } from "next";
import { SubHeader } from "@/components/shell/sub-header";
import { DataBackup } from "@/features/settings/data-backup";
export const metadata: Metadata = { title: "Backup & Restore" };

export default function Page() {
  return (
    <>
      <SubHeader title="Backup & Restore" subtitle="Your progress is stored only on this device." />
      <DataBackup />
    </>
  );
}
