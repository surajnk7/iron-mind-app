import { CircleAlert, Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { BackupInspection, BackupPreview, Finding } from "@/storage";
import { formatDay, formatStamp, plural } from "./format";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-tint px-3 py-2.5">
      <p className="text-caption text-muted">{label}</p>
      <p className="tnum text-h3 font-extrabold text-navy">{value}</p>
    </div>
  );
}

function Findings({ items, tone }: { items: Finding[]; tone: "error" | "warn" }) {
  if (!items.length) return null;
  const Icon = tone === "error" ? CircleAlert : Info;
  return (
    <ul className={tone === "error" ? "space-y-2" : "mt-3 space-y-2"}>
      {items.map((f) => (
        <li key={f.code} className={`flex gap-2.5 rounded-md p-3 text-caption ${tone === "error" ? "bg-danger-soft text-navy" : "bg-tint-amber text-navy"}`}>
          <Icon aria-hidden size={18} className={`mt-px shrink-0 ${tone === "error" ? "text-danger" : "text-tint-amber-ink"}`} />
          <div className="min-w-0">
            <p>{f.message}</p>
            {f.issues && (
              <ul className="mt-1.5 space-y-0.5 text-muted">
                {f.issues.slice(0, 6).map((i) => (
                  <li key={i.path + i.message} className="break-words">
                    <code className="rounded bg-surface px-1">{i.path}</code> {i.message}
                  </li>
                ))}
                {f.issues.length > 6 && <li>and {f.issues.length - 6} more</li>}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RejectedBackup({ inspection }: { inspection: Extract<BackupInspection, { ok: false }> }) {
  return (
    <div>
      <p className="mb-3 text-body text-navy">This file can&apos;t be restored. Nothing on this device was changed.</p>
      <Findings items={inspection.errors} tone="error" />
    </div>
  );
}

const STATUS_LABEL: Record<BackupPreview["habits"][number]["status"], string> = {
  active: "",
  "starts-tomorrow": "starts tomorrow",
  "ending-tomorrow": "ends tomorrow",
  removed: "removed",
};

/** What the user is about to restore, and what it will replace. */
export function BackupPreviewView({ inspection }: { inspection: Extract<BackupInspection, { ok: true }> }) {
  const p = inspection.preview;
  return (
    <div className="space-y-4">
      <Card tone="wash" pad="md">
        <p className="text-h3 font-bold text-navy">{p.userName}</p>
        <p className="mt-0.5 text-caption text-muted">
          Backed up {formatStamp(p.exportedAt)}
          {p.appVersion ? ` · app v${p.appVersion}` : ""}
        </p>
        <p className="text-caption text-muted">Started {formatDay(p.startDate)}</p>
      </Card>

      <section aria-label="Progress in this backup">
        <h3 className="mb-2 text-h3 font-bold text-navy">Progress as of today</h3>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Current streak" value={plural(p.now.current, "day")} />
          <Stat label="Best streak" value={plural(p.now.best, "day")} />
          <Stat label="Completed days" value={String(p.now.completedDays)} />
          <Stat label="Perfect days" value={String(p.now.perfectDays)} />
        </div>
        {p.asOfExport && (
          <p className="mt-2 text-caption text-muted">
            When it was backed up your streak was {plural(p.asOfExport.current, "day")}.
          </p>
        )}
        <p className="mt-2 text-caption text-muted">
          {plural(p.counts.entries, "day")} of history, {formatDay(p.firstEntry)} to {formatDay(p.lastEntry)}
          {p.now.activeChallenge ? ` · ${p.now.activeChallenge}-day challenge, ${p.now.challengeProgress} of ${p.now.activeChallenge}` : ""}
          {p.counts.restores || p.counts.pauses ? ` · ${plural(p.counts.restores, "restore")}, ${plural(p.counts.pauses, "pause")}` : ""}
        </p>
      </section>

      <section aria-label="Habits in this backup">
        <h3 className="mb-2 text-h3 font-bold text-navy">Habits</h3>
        <ul className="flex flex-wrap gap-1.5">
          {p.habits.map((h) => (
            <li key={h.name} className={`rounded-full px-3 py-1 text-caption font-semibold ${h.status === "removed" ? "bg-tint text-faint line-through" : "bg-brand-soft text-brand"}`}>
              {h.name}
              {STATUS_LABEL[h.status] && <span className="font-normal"> ({STATUS_LABEL[h.status]})</span>}
            </li>
          ))}
        </ul>
      </section>

      {p.replaces ? (
        <Card tone="plain" pad="md" className="border-danger/30">
          <p className="text-h3 font-bold text-navy">This will replace what&apos;s on this device</p>
          <p className="mt-1 text-caption text-muted">
            Now on this device: {p.replaces.userName}, {plural(p.replaces.entries, "day")} of history, streak {p.replaces.current}, best {p.replaces.best}.
            Your current data is kept for one undo.
          </p>
        </Card>
      ) : (
        <p className="text-caption text-muted">Nothing is saved on this device yet, so nothing will be replaced.</p>
      )}

      <Findings items={inspection.warnings} tone="warn" />
    </div>
  );
}
