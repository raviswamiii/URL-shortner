"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { CloseIcon } from "./icons";

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
};

/**
 * Modal dialog built on the native <dialog> element, so focus trapping, Esc to close and the
 * backdrop come from the browser. `onClose` runs for Esc and the close button, and also when
 * the parent closes the dialog by setting `open` to false, so it must be safe to call twice.
 * The close button closes the native dialog first, like Esc, so the page is no longer inert when
 * `onClose` runs and a parent can move focus back to its trigger.
 * Children only render while open, so forms inside start fresh each time.
 */
export function Dialog({ open, onClose, title, children }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={titleId}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100%-2rem))] overflow-y-auto rounded-3xl border-2 border-line bg-surface p-0 text-foreground shadow-hard-lg backdrop:bg-black/50"
    >
      {open ? (
        <div className="p-6 sm:p-8">
          <div className="mb-5 flex items-start justify-between gap-4">
            <h2 id={titleId} className="font-display text-xl font-bold">
              {title}
            </h2>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close"
              className="-mt-1 -mr-1 rounded-lg p-1 text-muted transition-colors hover:text-foreground"
            >
              <CloseIcon width={20} height={20} />
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}
