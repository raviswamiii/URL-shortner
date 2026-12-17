"use client";

import { useState, type ReactNode } from "react";
import { useAdminAuth } from "@/components/auth/AdminAuthProvider";
import { FormStatus, TextField } from "@/components/forms/fields";
import { Dialog } from "@/components/ui/Dialog";
import { buttonClass } from "@/components/ui/styles";

/** An action waiting for the admin to confirm it. */
export type PendingAction = {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  tone: "primary" | "danger";
  /** When set, the admin must type this text (an email address) before confirming. */
  confirmText?: string;
  /** Runs the request with what was typed; returns the message shown on the page afterwards. */
  run: (typed: string) => Promise<string>;
};

type ConfirmDialogProps = {
  action: PendingAction | null;
  onClose: () => void;
  /** Called with the success message once the action has run. */
  onDone: (message: string) => void;
};

/** Confirmation step for every change an admin makes. Errors stay in the dialog so the admin can retry. */
export function ConfirmDialog({ action, onClose, onDone }: ConfirmDialogProps) {
  return (
    <Dialog open={action !== null} onClose={onClose} title={action?.title ?? ""}>
      {action ? <ConfirmBody action={action} onClose={onClose} onDone={onDone} /> : null}
    </Dialog>
  );
}

function ConfirmBody({
  action,
  onClose,
  onDone,
}: {
  action: PendingAction;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { handleAuthError } = useAdminAuth();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsText = action.confirmText !== undefined;
  const textMatches = !needsText || typed.trim().toLowerCase() === action.confirmText?.toLowerCase();

  async function confirm() {
    if (busy || !textMatches) return;
    setBusy(true);
    setError(null);
    try {
      const message = await action.run(typed.trim());
      onDone(message);
    } catch (caught) {
      if (handleAuthError(caught)) onClose();
      else setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void confirm();
      }}
      aria-busy={busy}
    >
      <div className="space-y-3 text-sm leading-relaxed text-muted">{action.description}</div>
      {needsText ? (
        <TextField
          className="mt-5"
          label={`Type ${action.confirmText} to confirm`}
          name="confirm"
          autoComplete="off"
          spellCheck={false}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      ) : null}
      <div className="mt-4">
        <FormStatus tone="error" message={error} />
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onClose} className={buttonClass("secondary", "sm")}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy || !textMatches}
          className={`${buttonClass(action.tone, "sm")} disabled:pointer-events-none disabled:opacity-50`}
        >
          {busy ? "Working..." : action.confirmLabel}
        </button>
      </div>
    </form>
  );
}
