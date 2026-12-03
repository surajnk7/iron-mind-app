"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { HABIT_ICON_COMPONENTS } from "@/components/shared/habit-icons";
import { IconPicker } from "@/components/shared/icon-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/dialog";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pill } from "@/components/ui/pill";
import { appStore, useApp } from "@/state/app-store";
import { NAME_MAX } from "@/storage/mutations";
import type { HabitIcon } from "@/storage/schema";
import { buildHabitManagement, type ManagedHabit } from "./habit-model";

const ERRORS: Record<string, string> = {
  "name-required": "Type a name for your habit.",
  "name-too-long": `Keep it under ${NAME_MAX + 1} characters.`,
  "duplicate-name": "You already have a habit with that name.",
  "min-habits": "You need at least 2 habits.",
  "save-failed": "Couldn't save that. Please try again.",
};
const errorText = (code: string) => ERRORS[code] ?? "Couldn't make that change.";

/** Settings > Habits: add, rename, remove. Additions and removals start tomorrow; 2 habits always remain. */
export function HabitSettings() {
  const data = useApp((s) => s.data);
  const today = useApp((s) => s.today);
  const view = useMemo(() => buildHabitManagement(data, today), [data, today]);

  const [name, setName] = useState("");
  const [icon, setIcon] = useState<HabitIcon>("target");
  const [addError, setAddError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ManagedHabit | null>(null);

  const add = () => {
    const res = appStore.getState().addHabit({ name, icon });
    if (res.ok) {
      setName("");
      setAddError(null);
    } else setAddError(errorText(res.code));
  };

  const remove = (h: ManagedHabit) => {
    const res = appStore.getState().removeHabit(h.id);
    setRowError(res.ok ? null : errorText(res.code));
  };
  const undo = (h: ManagedHabit) => {
    const res = appStore.getState().undoHabitRemoval(h.id);
    setRowError(res.ok ? null : errorText(res.code));
  };

  const { today: now, tomorrow: next } = view;

  return (
    <div className="space-y-5">
      <Card tone="wash" pad="md" className="space-y-1" data-testid="habit-summary">
        <p className="text-h3 font-bold text-navy">
          {now.total} habits today. Complete {now.required} to keep your streak.
        </p>
        {view.changesTomorrow && (
          <p className="text-caption text-muted" data-testid="habit-tomorrow">
            From tomorrow: {next.total} habits, {next.required} needed.
          </p>
        )}
      </Card>

      <ul className="flex flex-col gap-2.5" aria-label="Your habits">
        {view.habits.map((h) => {
          const Icon = HABIT_ICON_COMPONENTS[h.icon];
          return (
            <li key={h.id} data-testid="habit-row" data-status={h.status} className="rounded-lg border border-line bg-surface p-3.5 shadow-card">
              <div className="flex items-center gap-3">
                <IconCircle icon={Icon} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-h3 font-bold text-navy">{h.name}</p>
                  {h.status === "starting" && <Pill tone="brand">Starts tomorrow</Pill>}
                  {h.status === "ending" && <Pill tone="neutral" className="bg-tint-amber text-tint-amber-ink">Ends after today</Pill>}
                </div>
                {h.status !== "ending" && (
                  <button type="button" aria-label={`Edit ${h.name}`} onClick={() => setEditing(h)} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-tint">
                    <Pencil size={18} />
                  </button>
                )}
                {h.status === "ending" ? (
                  <Button size="sm" variant="secondary" leadingIcon={<Undo2 size={16} />} aria-label={`Undo removing ${h.name}`} onClick={() => undo(h)}>
                    Undo
                  </Button>
                ) : (
                  <button
                    type="button"
                    aria-label={`Remove ${h.name}`}
                    disabled={!h.canRemove}
                    onClick={() => remove(h)}
                    className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger disabled:pointer-events-none disabled:opacity-35"
                  >
                    <Trash2 size={18} />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <p role="status" aria-live="polite" className="empty:hidden text-caption font-semibold text-danger">
        {rowError}
      </p>
      <p className="text-caption text-muted">
        {next.total <= 2 ? "You need at least 2 habits, so removing is switched off. " : ""}Removing a habit takes effect tomorrow, and its history stays in your Journey.
      </p>

      <Card tone="wash" pad="md" className="space-y-3">
        <h2 className="text-h3 font-bold text-navy">Add a habit</h2>
        <label htmlFor="new-habit" className="sr-only">
          Habit name
        </label>
        <input
          id="new-habit"
          value={name}
          maxLength={NAME_MAX}
          placeholder="e.g. Reading"
          onChange={(e) => {
            setName(e.target.value);
            setAddError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          className="h-12 w-full rounded-full border border-line-strong bg-surface px-4 text-body text-navy placeholder:text-muted"
        />
        <IconPicker value={icon} onChange={setIcon} />
        <p role="alert" className="empty:hidden text-caption font-semibold text-danger">
          {addError}
        </p>
        <Button size="md" className="w-full" leadingIcon={<Plus size={18} />} onClick={add}>
          Add habit
        </Button>
        <p className="text-caption text-muted">New habits start tomorrow, so today&apos;s progress doesn&apos;t change.</p>
      </Card>

      <EditSheet key={editing?.id ?? "none"} habit={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function EditSheet({ habit, onClose }: { habit: ManagedHabit | null; onClose: () => void }) {
  const [name, setName] = useState(habit?.name ?? "");
  const [icon, setIcon] = useState<HabitIcon>(habit?.icon ?? "target");
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (!habit) return;
    const res = appStore.getState().editHabit(habit.id, { name, icon });
    if (res.ok) onClose();
    else setError(errorText(res.code));
  };

  return (
    <Sheet
      open={habit !== null}
      onClose={onClose}
      title="Edit habit"
      description="Renaming keeps all of this habit's history."
      footer={
        <div className="grid gap-1.5">
          <Button size="md" onClick={save}>
            Save
          </Button>
          <Button size="md" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="edit-habit" className="text-h3 font-bold text-navy">
            Name
          </label>
          <input
            id="edit-habit"
            value={name}
            maxLength={NAME_MAX}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              }
            }}
            className="h-12 w-full rounded-full border border-line-strong bg-surface px-4 text-body text-navy"
          />
        </div>
        <IconPicker value={icon} onChange={setIcon} />
        <p role="alert" className="empty:hidden text-caption font-semibold text-danger">
          {error}
        </p>
      </div>
    </Sheet>
  );
}
