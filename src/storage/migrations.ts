import { CURRENT_SCHEMA_VERSION } from "./schema";

/**
 * Schema migrations, shared by Local Storage loading and backup import so both go through the
 * same upgrade path.
 *
 * `MIGRATIONS[n]` upgrades data written by schema version n to version n + 1. It receives and
 * returns the plain, UNVALIDATED data object; the caller validates the final result.
 * Version 1 is the first schema, so the table is empty today. To ship schema 2:
 *   1. bump CURRENT_SCHEMA_VERSION, 2. add `MIGRATIONS[1] = (data) => ({ ...data, ... })`,
 *   3. add a fixture test with a real v1 file.
 * Migrations must be pure and must never delete user history.
 */
export type MigrationStep = (data: Record<string, unknown>) => Record<string, unknown>;
export const MIGRATIONS: Readonly<Record<number, MigrationStep>> = {};

export type MigrationResult =
  | { ok: true; data: Record<string, unknown>; applied: number[] }
  | { ok: false; code: "missing-step" | "step-failed"; atVersion: number };

export function migrate(
  data: Record<string, unknown>,
  from: number,
  to: number = CURRENT_SCHEMA_VERSION,
  steps: Readonly<Record<number, MigrationStep>> = MIGRATIONS,
): MigrationResult {
  let current = data;
  const applied: number[] = [];
  for (let v = from; v < to; v++) {
    const step = steps[v];
    if (!step) return { ok: false, code: "missing-step", atVersion: v };
    try {
      current = step(structuredClone(current));
    } catch {
      return { ok: false, code: "step-failed", atVersion: v };
    }
    applied.push(v);
  }
  return { ok: true, data: current, applied };
}

export type VersionCheck =
  | { kind: "current" }
  | { kind: "older"; from: number }
  | { kind: "newer"; found: number }
  | { kind: "invalid" };

export function checkVersion(value: unknown): VersionCheck {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) return { kind: "invalid" };
  if (value === CURRENT_SCHEMA_VERSION) return { kind: "current" };
  return value < CURRENT_SCHEMA_VERSION ? { kind: "older", from: value } : { kind: "newer", found: value };
}
