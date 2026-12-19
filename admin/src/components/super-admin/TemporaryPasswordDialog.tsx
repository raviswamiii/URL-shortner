"use client";

import { CopyableValue } from "@/components/ui/CopyableValue";
import { Dialog } from "@/components/ui/Dialog";
import { buttonClass } from "@/components/ui/styles";
import type { CreatedAdmin } from "@/lib/admin";
import { formatDateTime } from "@/lib/format";

type TemporaryPasswordDialogProps = {
  created: CreatedAdmin | null;
  /** Clears the password and setup code from memory: they are never shown again. */
  onClose: () => void;
};

/** Shows a new admin's temporary password, and 2FA setup code while 2FA is on, once with copy buttons. */
export function TemporaryPasswordDialog({ created, onClose }: TemporaryPasswordDialogProps) {
  return (
    <Dialog open={created !== null} onClose={onClose} title="Admin account created">
      {created ? <CreatedAdminBody created={created} onClose={onClose} /> : null}
    </Dialog>
  );
}

function CreatedAdminBody({ created, onClose }: { created: CreatedAdmin; onClose: () => void }) {
  const { setup_code: setupCode, setup_code_expires_at: setupCodeExpiresAt } = created;
  const withSetupCode = setupCode !== null && setupCodeExpiresAt !== null;
  return (
    <div>
      <p className="text-sm leading-relaxed text-muted">
        {withSetupCode ? (
          <>
            Give <strong className="break-all text-foreground">{created.user.email}</strong> these over a private
            channel, ideally two different ones. They won&apos;t be shown again.
          </>
        ) : (
          <>
            Give <strong className="break-all text-foreground">{created.user.email}</strong> this over a private
            channel. It won&apos;t be shown again.
          </>
        )}
      </p>
      <h3 className="mt-5 text-sm font-semibold">Temporary password</h3>
      <p className="mt-1 text-sm text-muted">They must replace it the first time they sign in.</p>
      <div className="mt-3">
        <CopyableValue value={created.temporary_password} label="temporary password" />
      </div>
      {withSetupCode ? (
        <>
          <h3 className="mt-3 text-sm font-semibold">Two-factor setup code</h3>
          <p className="mt-1 text-sm text-muted">
            They enter it with their password to set up their authenticator app. Valid until{" "}
            {formatDateTime(setupCodeExpiresAt)}.
          </p>
          <div className="mt-3">
            <CopyableValue value={setupCode} label="setup code" />
          </div>
        </>
      ) : null}
      <div className="mt-2 flex justify-end">
        <button type="button" onClick={onClose} className={buttonClass("primary", "sm")}>
          {withSetupCode ? "I've saved them" : "I've saved it"}
        </button>
      </div>
    </div>
  );
}
