"use client";

import { useRef, useState } from "react";
import { Download, RotateCcw, ShieldCheck, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Sheet } from "@/components/ui/dialog";
import { downloadTextFile } from "@/lib/download";
import { appStore, useApp } from "@/state/app-store";
import type { BackupInspection } from "@/storage";
import { formatStamp } from "./format";
import { BackupPreviewView, RejectedBackup } from "./restore-preview";

const MAX_BYTES = 8 * 1024 * 1024;

type Flow =
  | { step: "idle" }
  | { step: "preview"; inspection: BackupInspection; fileName: string }
  | { step: "erase" };

/** Settings > Backup & Restore: export, restore with preview + confirmation, undo, erase. */
export function DataBackup() {
  const status = useApp((s) => s.status);
  const undo = useApp((s) => s.undo);
  const data = useApp((s) => s.data);
  const inputRef = useRef<HTMLInputElement>(null);
  const [flow, setFlow] = useState<Flow>({ step: "idle" });
  const [confirmed, setConfirmed] = useState(false);
  const [keepUndo, setKeepUndo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const ready = status === "ready";
  const corrupt = status === "corrupt";
  const hasData = ready && data.user !== null;
  const close = () => {
    if (busy) return;
    setFlow({ step: "idle" });
    setConfirmed(false);
  };

  const onExport = () => {
    const { json, filename } = appStore.getState().exportBackup();
    downloadTextFile(filename, json);
    setMessage({
      tone: "ok",
      text: `Saved ${filename}. Keep it somewhere safe, like your cloud drive or email.`,
    });
  };

  const onExportRaw = () => {
    const { json, filename } = appStore.getState().exportRawData();
    downloadTextFile(filename, json);
    setMessage({
      tone: "ok",
      text: `Saved ${filename}. This is a raw copy of what's on the device.`,
    });
  };

  const onPickFile = async (file: File | undefined) => {
    if (inputRef.current) inputRef.current.value = ""; // allow choosing the same file again
    if (!file) return;
    setMessage(null);
    if (file.size > MAX_BYTES) {
      setMessage({
        tone: "error",
        text: "That file is too large to be an Iron Mind backup.",
      });
      return;
    }
    try {
      const text = await file.text();
      const inspection = appStore.getState().inspectBackupText(text);
      setConfirmed(false);
      setFlow({ step: "preview", inspection, fileName: file.name });
    } catch {
      setMessage({
        tone: "error",
        text: "That file couldn't be read. Nothing was changed.",
      });
    }
  };

  const onRestore = () => {
    if (flow.step !== "preview" || !flow.inspection.ok) return;
    setBusy(true);
    const res = appStore
      .getState()
      .restoreBackup(flow.inspection, { overwriteUnreadable: corrupt });
    setBusy(false);
    setFlow({ step: "idle" });
    setConfirmed(false);
    setMessage(
      res.ok
        ? {
            tone: "ok",
            text: res.undoAvailable
              ? "Backup restored. You can undo this below."
              : "Backup restored.",
          }
        : {
            tone: "error",
            text: `${res.message}${res.restoredPrevious ? " Your previous data is unchanged." : ""}`,
          },
    );
  };

  const onUndo = () => {
    const res = appStore.getState().undoRestore();
    setMessage(
      res.ok
        ? { tone: "ok", text: "Undone. Your previous data is back." }
        : { tone: "error", text: res.message },
    );
  };

  const onErase = () => {
    setBusy(true);
    const res = appStore.getState().eraseAll({ keepUndo });
    setBusy(false);
    setFlow({ step: "idle" });
    setConfirmed(false);
    setMessage(
      res.ok
        ? {
            tone: "ok",
            text: res.undoAvailable
              ? "All data erased. You can undo this below."
              : "All data erased.",
          }
        : { tone: "error", text: res.message },
    );
  };

  const insp = flow.step === "preview" ? flow.inspection : null;
  const replaces = insp?.ok ? insp.preview.replaces !== null || corrupt : false;
  const canRestore = insp?.ok === true && (!replaces || confirmed);

  return (
    <section aria-label="Backup and restore" className="space-y-4">
      <Card pad="lg" className="space-y-4">
        <div className="flex items-start gap-3">
          <IconCircle icon={ShieldCheck} />
          <p className="text-body text-navy">
            Your progress is stored only on this device. Export a backup file to
            keep it safe, or to move to a new phone.
          </p>
        </div>

        {corrupt && (
          <p className="rounded-md bg-danger-soft p-3 text-caption text-navy">
            Your saved data can&apos;t be read. Export a raw copy first, then
            restore a backup or start over.
          </p>
        )}

        <div className="grid gap-2.5">
          {hasData && (
            <Button
              size="md"
              leadingIcon={<Download size={18} />}
              onClick={onExport}
            >
              Export backup
            </Button>
          )}
          {corrupt && (
            <Button
              size="md"
              leadingIcon={<Download size={18} />}
              onClick={onExportRaw}
            >
              Export raw data
            </Button>
          )}
          <Button
            size="md"
            variant="secondary"
            leadingIcon={<Upload size={18} />}
            disabled={!ready && !corrupt}
            onClick={() => inputRef.current?.click()}
          >
            Restore from backup
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose a backup file"
            onChange={(e) => void onPickFile(e.target.files?.[0])}
          />
        </div>

        <p
          role="status"
          aria-live="polite"
          className={`text-caption ${message?.tone === "error" ? "font-semibold text-danger" : "text-muted"}`}
        >
          {message?.text}
        </p>

        {undo && (
          <div className="flex items-center justify-between gap-3 rounded-md bg-tint p-3">
            <p className="text-caption text-navy">
              {undo.reason === "reset"
                ? "Data was erased"
                : "A backup was restored"}{" "}
              on {formatStamp(undo.savedAt)}.
            </p>
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={<RotateCcw size={16} />}
              onClick={onUndo}
            >
              Undo
            </Button>
          </div>
        )}
      </Card>

      {(hasData || corrupt) && (
        <Card pad="lg" className="space-y-3">
          <h2 className="text-h3 font-bold text-navy">Erase all data</h2>
          <p className="text-caption text-muted">
            Removes your profile, habits and history from this device. Export a
            backup first if you might want it back.
          </p>
          <Button
            size="md"
            variant="secondary"
            className="border-danger/40 text-danger hover:bg-danger-soft"
            leadingIcon={<Trash2 size={18} />}
            onClick={() => {
              setConfirmed(false);
              setFlow({ step: "erase" });
            }}
          >
            Erase all data
          </Button>
        </Card>
      )}

      <Sheet
        open={flow.step === "preview"}
        onClose={close}
        dismissible={!busy}
        title={insp?.ok ? "Restore this backup?" : "Can't restore this file"}
        description={flow.step === "preview" ? flow.fileName : undefined}
        footer={
          insp?.ok ? (
            <div className="grid gap-1.5">
              {replaces && (
                <label className="flex min-h-11 items-start gap-3 text-body text-navy">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-1 size-5 accent-brand"
                  />
                  <span>
                    I understand this replaces the data on this device.
                  </span>
                </label>
              )}
              <Button
                size="md"
                disabled={!canRestore || busy}
                onClick={onRestore}
              >
                Restore backup
              </Button>
              <Button size="md" variant="ghost" onClick={close}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button size="md" className="w-full" onClick={close}>
              Close
            </Button>
          )
        }
      >
        {insp && !insp.ok && <RejectedBackup inspection={insp} />}
        {insp?.ok && <BackupPreviewView inspection={insp} />}
      </Sheet>

      <Sheet
        open={flow.step === "erase"}
        onClose={close}
        dismissible={!busy}
        title="Erase all data?"
        description="This removes your profile, habits, streak and history from this device."
        footer={
          <div className="grid gap-1.5">
            <label className="flex min-h-11 items-start gap-3 text-body text-navy">
              <input
                type="checkbox"
                checked={keepUndo}
                onChange={(e) => setKeepUndo(e.target.checked)}
                className="mt-1 size-5 accent-brand"
              />
              <span>Keep a copy so I can undo this</span>
            </label>
            <label className="mt-2 flex min-h-11 items-start gap-3 text-body text-navy">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-1 size-5 accent-brand"
              />
              <span>
                I understand this can&apos;t be recovered without a backup
                {keepUndo ? " or the undo copy" : ""}.
              </span>
            </label>
            <Button
              size="md"
              variant="danger"
              disabled={!confirmed || busy}
              onClick={onErase}
            >
              Erase all data
            </Button>
            <Button size="md" variant="ghost" onClick={close}>
              Cancel
            </Button>
          </div>
        }
      >
        <p className="pb-2 text-body text-navy">
          Export a backup first if you might want your progress back.
        </p>
      </Sheet>
    </section>
  );
}
