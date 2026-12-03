"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { appStore, useApp } from "@/state/app-store";
import { NAME_MAX } from "@/storage/mutations";
import { formatDay } from "./format";

const ERRORS: Record<string, string> = {
  "name-required": "Type a name.",
  "name-too-long": `Keep it under ${NAME_MAX + 1} characters.`,
  "save-failed": "Couldn't save that. Please try again.",
};

/** Settings > Profile: the name shown on Home. Changing it never touches progress. */
export function ProfileSettings() {
  const user = useApp((s) => s.data.user);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  if (!user) return null;

  const value = draft ?? user.name;
  const changed = value.replace(/\s+/g, " ").trim() !== user.name;

  const save = () => {
    const res = appStore.getState().renameUser(value);
    if (res.ok) {
      setDraft(null);
      setError(null);
      setSaved(true);
    } else {
      setSaved(false);
      setError(ERRORS[res.code] ?? "Couldn't save that.");
    }
  };

  return (
    <Card pad="lg" className="space-y-5">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label htmlFor="profile-name" className="block text-h3 font-bold text-navy">
          Your name
        </label>
        <input
          id="profile-name"
          value={value}
          maxLength={NAME_MAX}
          autoComplete="given-name"
          onChange={(e) => {
            setDraft(e.target.value);
            setSaved(false);
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby="profile-note"
          className="h-14 w-full rounded-lg border border-line-strong bg-surface px-4 text-h3 font-semibold text-navy"
        />
        <p id="profile-note" className="text-caption text-muted">
          Shown in the greeting on Home. Changing it doesn&apos;t affect your streak or history.
        </p>
        <div role="status" aria-live="polite" className="min-h-5 text-caption font-semibold">
          {error && <span className="text-danger">{error}</span>}
          {saved && !error && (
            <span className="inline-flex items-center gap-1.5 text-tint-green-ink">
              <Check aria-hidden size={16} /> Saved
            </span>
          )}
        </div>
        <Button type="submit" size="md" className="w-full" disabled={!changed}>
          Save name
        </Button>
      </form>
      <p className="border-t border-line pt-4 text-caption text-muted">
        Your journey began on <span className="font-semibold text-navy">{formatDay(user.createdAt)}</span>.
      </p>
    </Card>
  );
}
