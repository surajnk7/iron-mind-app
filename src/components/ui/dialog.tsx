"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { restoreFocus } from "@/lib/focus";

/**
 * Bottom sheet on the native <dialog> element: focus is trapped, Esc closes, the page behind is
 * inert, and screen readers announce it as a modal, all without a library.
 * `dismissible={false}` blocks Esc / backdrop close while an operation is running.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  dismissible = true,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  dismissible?: boolean;
  /** Pinned to the bottom of the sheet, always visible while the content scrolls. */
  footer?: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  // Where focus goes back to when the sheet closes. The browser does this for a dialog that is closed,
  // but not for one that is removed from the page while open (a parent that re-keys it, a route change).
  const returnTo = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      el.showModal();
    }
    if (!open && el.open) el.close();
  }, [open]);

  useEffect(
    () => () => {
      const back = returnTo.current;
      returnTo.current = null;
      if (back) restoreFocus(back);
    },
    [],
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClose={onClose}
      onClick={(e) => {
        if (dismissible && e.target === ref.current) onClose();
      }}
      className={cn(
        "m-0 mt-auto w-full max-w-none bg-transparent p-0 text-navy backdrop:bg-navy/45 open:flex open:flex-col sm:mx-auto sm:max-w-app",
        className,
      )}
    >
      <div className="flex max-h-[90dvh] flex-col rounded-t-xl border border-b-0 border-line bg-surface shadow-float">
        <div className="min-h-0 flex-1 overflow-y-auto px-page pt-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="text-h2 font-bold text-navy">
              {title}
            </h2>
            {dismissible && (
              <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 grid size-11 place-items-center rounded-full text-muted hover:bg-tint">
                <X size={20} />
              </button>
            )}
          </div>
          {description && (
            <p id={descId} className="mt-1 break-words text-body text-muted">
              {description}
            </p>
          )}
          <div className={cn("mt-4", !footer && "pb-[max(24px,env(safe-area-inset-bottom))]")}>{children}</div>
        </div>
        {footer && (
          <div className="shrink-0 border-t border-line px-page pb-[max(16px,env(safe-area-inset-bottom))] pt-3">{footer}</div>
        )}
      </div>
    </dialog>
  );
}
