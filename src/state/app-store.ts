"use client";

import { useMemo } from "react";
import { useStore } from "zustand";
import { evaluate } from "@/domain/evaluate";
import type { Evaluation } from "@/domain/types";
import { AppRepository, browserStore, toEngineInput } from "@/storage";
import { createAppStore, type AppStore } from "./store";

/** The app-wide store (browser only). Components never touch Local Storage directly. */
export const appStore = createAppStore({
  repository: new AppRepository(typeof window === "undefined" ? null : browserStore()),
  appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? "dev",
});

export function useApp<T>(selector: (s: AppStore) => T): T {
  return useStore(appStore, selector);
}

/** The rules engine's view of today, recomputed only when the data or the day changes. */
export function useEvaluation(): Evaluation | null {
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const status = useApp((s) => s.status);
  return useMemo(() => {
    const input = status === "ready" ? toEngineInput(data) : null;
    return input ? evaluate(input, today) : null;
  }, [data, today, status]);
}
