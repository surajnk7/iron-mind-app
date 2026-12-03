import type { Metadata } from "next";
import { SubHeader } from "@/components/shell/sub-header";
import { HabitSettings } from "@/features/settings/habit-settings";
import { RequireProfile } from "@/features/settings/require-profile";
export const metadata: Metadata = { title: "Habits" };

export default function Page() {
  return (
    <>
      <SubHeader title="Habits" subtitle="What you do every day." />
      <RequireProfile>
        <HabitSettings />
      </RequireProfile>
    </>
  );
}
