"use client";

import { useApp, useEvaluation } from "@/state/app-store";
import type { AppData } from "@/storage/schema";
import type { Evaluation } from "@/domain/types";
import type { DateKey } from "@/domain/dates";

/** Data + engine view for Journey and Calendar. `status` tells the caller whether to show a skeleton. */
export function useJourneyData(): { status: ReturnType<typeof useApp<string>>; data: AppData; ev: Evaluation | null; today: DateKey } {
  const status = useApp((s) => s.status);
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const ev = useEvaluation();
  return { status, data, ev: data.user ? ev : null, today };
}
