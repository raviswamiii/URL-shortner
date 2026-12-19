"use client";

import { CopyableValue } from "@/components/ui/CopyableValue";
import { Dialog } from "@/components/ui/Dialog";
import { buttonClass } from "@/components/ui/styles";
import type { SetupCode } from "@/lib/admin";
import { formatDateTime } from "@/lib/format";

export type IssuedSetupCode = SetupCode & { email: string };

type SetupCodeDialogProps = {
  issued: IssuedSetupCode | null;
  /** Clears the code from memory: it is never shown again. */
  onClose: () => void;
};

/** Shows a new 2FA setup code once, after a super admin reset an admin's two-factor authentication. */
export function SetupCodeDialog({ issued, onClose }: SetupCodeDialogProps) {
  return (
    <Dialog open={issued !== null} onClose={onClose} title="New two-factor setup code">
      {issued ? (
        <div>
          <p className="text-sm leading-relaxed text-muted">
            Give <strong className="break-all text-foreground">{issued.email}</strong> this code over a private
            channel. They sign in with their password, then enter it to set up their authenticator app again. It works
            once, until {formatDateTime(issued.expires_at)}, and won&apos;t be shown again.
          </p>
          <div className="mt-5">
            <CopyableValue value={issued.setup_code} label="setup code" />
          </div>
          <div className="mt-2 flex justify-end">
            <button type="button" onClick={onClose} className={buttonClass("primary", "sm")}>
              I&apos;ve saved it
            </button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
