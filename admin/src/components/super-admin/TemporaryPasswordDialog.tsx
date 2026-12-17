"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { CopyIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import type { CreatedAdmin } from "@/lib/admin";

type TemporaryPasswordDialogProps = {
  created: CreatedAdmin | null;
  /** Clears the password from memory: it is never shown again. */
  onClose: () => void;
};

/** Shows a new admin's temporary password once, with a copy button. */
export function TemporaryPasswordDialog({ created, onClose }: TemporaryPasswordDialogProps) {
  return (
    <Dialog open={created !== null} onClose={onClose} title="Admin account created">
      {created ? <TemporaryPasswordBody created={created} onClose={onClose} /> : null}
    </Dialog>
  );
}

function TemporaryPasswordBody({ created, onClose }: { created: CreatedAdmin; onClose: () => void }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const secret = created.temporary_password;

  async function copy() {
    try {
      await navigator.clipboard.writeText(secret);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  return (
    <div>
      <p className="text-sm leading-relaxed text-muted">
        Give <strong className="break-all text-foreground">{created.user.email}</strong> this temporary password over a
        private channel. It won&apos;t be shown again, and they must replace it the first time they sign in.
      </p>
      <div className="mt-5 flex items-center gap-3 rounded-2xl border-2 border-line bg-lavender p-4">
        <code className="min-w-0 flex-1 font-mono text-base font-semibold break-all select-all">{secret}</code>
        <button
          type="button"
          onClick={() => void copy()}
          aria-label="Copy temporary password"
          title="Copy"
          className={buttonClass("secondary", "sm")}
        >
          <CopyIcon width={16} height={16} />
          {copyState === "copied" ? "Copied" : "Copy"}
        </button>
      </div>
      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-xs text-muted">
        {copyState === "failed" ? "Couldn't copy. Select the password and copy it yourself." : null}
      </p>
      <div className="mt-4 flex justify-end">
        <button type="button" onClick={onClose} className={buttonClass("primary", "sm")}>
          I&apos;ve saved it
        </button>
      </div>
    </div>
  );
}
