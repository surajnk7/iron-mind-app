import { describe, expect, it } from "vitest";
import { addCustomHabit, type OnboardingForm, canContinue, initialForm, removeCustomHabit, selectedHabits, toggleHabitChoice, toOnboardingInput } from "./model";
import { completeOnboarding } from "@/storage/mutations";
import { emptyAppData } from "@/storage/schema";

describe("onboarding model", () => {
  it("starts with the four default habits selected", () => {
    const f = initialForm();
    expect(selectedHabits(f).map((h) => h.name)).toEqual(["Cybersecurity", "DSA", "Workout", "Tech News"]);
  });

  it("name step: needs 1-40 visible characters", () => {
    const f = initialForm();
    expect(canContinue("name", f)).toBe(false);
    expect(canContinue("name", { ...f, name: "   " })).toBe(false);
    expect(canContinue("name", { ...f, name: " Asha  " })).toBe(true);
    expect(canContinue("name", { ...f, name: "x".repeat(41) })).toBe(false);
  });

  it("habits step: at least 2 selected (confirmed rule 4)", () => {
    let f = initialForm();
    f = toggleHabitChoice(toggleHabitChoice(f, "dsa"), "workout"); // 2 left
    expect(canContinue("habits", f)).toBe(true);
    f = toggleHabitChoice(f, "cybersecurity"); // 1 left
    expect(canContinue("habits", f)).toBe(false);
    f = toggleHabitChoice(toggleHabitChoice(f, "tech-news"), "dsa"); // 0 -> 1
    expect(canContinue("habits", f)).toBe(false);
  });

  it("challenge step needs an explicit choice, 'Later' counts", () => {
    const f = initialForm();
    expect(canContinue("challenge", f)).toBe(false);
    expect(canContinue("challenge", { ...f, startChallenge: false })).toBe(true);
    expect(canContinue("challenge", { ...f, startChallenge: true })).toBe(true);
  });

  it("custom habits: trimmed, unique ignoring case, removable; defaults are not removable", () => {
    const f = initialForm();
    const a = addCustomHabit(f, "  Deep   Work ", "brain", "c1");
    if (!a.ok) throw new Error("expected ok");
    expect(a.form.habits.at(-1)).toMatchObject({ name: "Deep Work", custom: true, selected: true });
    expect(addCustomHabit(a.form, "deep work", "brain", "c2")).toEqual({ ok: false, code: "duplicate" });
    expect(addCustomHabit(a.form, "dsa", "code", "c3")).toEqual({ ok: false, code: "duplicate" });
    expect(addCustomHabit(a.form, " ", "brain", "c4")).toEqual({ ok: false, code: "name-required" });
    expect(addCustomHabit(a.form, "x".repeat(41), "brain", "c5")).toEqual({ ok: false, code: "name-too-long" });
    expect(removeCustomHabit(a.form, "c1").habits).toHaveLength(4);
    expect(removeCustomHabit(a.form, "dsa").habits).toHaveLength(5);
  });

  it("the form becomes valid onboarding input: place -> weather settings, notifications flag, challenge", () => {
    let f: OnboardingForm = { ...initialForm(), name: "Asha", notifications: true, startChallenge: true, place: { id: "1", name: "Udupi", region: "Karnataka, India", latitude: 13.34, longitude: 74.74 } };
    f = toggleHabitChoice(f, "workout");
    const input = toOnboardingInput(f);
    expect(input.settings).toEqual({ notifications: true, weather: true, location: "Udupi", latitude: 13.34, longitude: 74.74 });
    expect(input.startChallenge).toBe(true);
    expect(input.habits.map((h) => h.name)).toEqual(["Cybersecurity", "DSA", "Tech News"]);
    const res = completeOnboarding(emptyAppData(), input, "2026-03-02");
    expect(res.ok).toBe(true);
  });

  it("skipping location and notifications leaves them off", () => {
    const input = toOnboardingInput({ ...initialForm(), name: "A", startChallenge: false });
    expect(input.settings).toEqual({ notifications: false, weather: false, location: null, latitude: null, longitude: null });
    expect(input.startChallenge).toBe(false);
  });

  it("any form the UI lets through is accepted by the store rules", () => {
    // names, habit counts 2..N, with custom habits: canContinue() true everywhere => completeOnboarding ok
    let f: OnboardingForm = { ...initialForm(), name: "Asha", startChallenge: false };
    for (let i = 0; i < 6; i++) {
      const r = addCustomHabit(f, `Custom ${i}`, "target", `c${i}`);
      if (r.ok) f = r.form;
    }
    for (const h of f.habits) {
      f = toggleHabitChoice(f, h.key);
      const ok = canContinue("habits", f);
      expect(completeOnboarding(emptyAppData(), toOnboardingInput(f), "2026-03-02").ok).toBe(ok && canContinue("name", f));
    }
  });
});
