/**
 * Time-of-day header scenes (decisions D1 + Q28).
 * Pure functions only: callers pass the hour so this is trivially testable and
 * never touches `Date` during server rendering.
 */
export type SceneId = "morning" | "afternoon" | "evening" | "night";

export interface Scene {
  id: SceneId;
  /** Greeting shown over the header image. */
  greeting: string;
  /** Header text colour token. Night is the only scene with white text (Option B). */
  textOn: "navy" | "white";
  /** Local-time window [startHour, endHour). Night wraps past midnight. */
  hours: readonly [number, number];
}

export const SCENES: Record<SceneId, Scene> = {
  morning: { id: "morning", greeting: "Good Morning", textOn: "navy", hours: [5, 12] },
  afternoon: { id: "afternoon", greeting: "Good Afternoon", textOn: "navy", hours: [12, 17] },
  evening: { id: "evening", greeting: "Good Evening", textOn: "navy", hours: [17, 21] },
  night: { id: "night", greeting: "Good Night", textOn: "white", hours: [21, 5] },
};

/** @param hour local hour 0-23 */
export function sceneForHour(hour: number): Scene {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h < 12) return SCENES.morning;
  if (h >= 12 && h < 17) return SCENES.afternoon;
  if (h >= 17 && h < 21) return SCENES.evening;
  return SCENES.night;
}

/** Background image paths (processed in Phase 0: crop 1536x827, webp). */
export const sceneImage = (id: SceneId, width: 720 | 1080 = 1080) =>
  `/art/backgrounds/${id}-${width}.webp`;
