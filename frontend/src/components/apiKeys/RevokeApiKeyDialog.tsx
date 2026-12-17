"use client";

import { useState } from "react";
import { FormStatus } from "@/components/forms/fields";
import { Dialog } from "@/components/ui/Dialog";
import { TrashIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { isSessionExpired } from "@/lib/api";
import { revokeApiKey, type ApiKey } from "@/lib/apiKeys";

type RevokeApiKeyDialogProps = {
  /** The key to revoke; null keeps the dialog closed. */
  apiKey: ApiKey | null;
  onClose: () => void;
  onRevoked: (apiKey: ApiKey) => void;
  onSessionExpired: () => void;
};

/** Confirms revoking a key: everything using it stops working at once. */
export function RevokeApiKeyDialog({ apiKey, onClose, onRevoked, onSessionExpired }: RevokeApiKeyDialogProps) {
  return (
    <Dialog open={apiKey !== null} onClose={onClose} title="Revoke this API key?">
      {apiKey ? (
        <RevokeConfirmation apiKey={apiKey} onCancel={onClose} onRevoked={onRevoked} onSessionExpired={onSessionExpired} />
      ) : null}
    </Dialog>
  );
}

function RevokeConfirmation({
  apiKey,
  onCancel,
  onRevoked,
  onSessionExpired,
}: {
  apiKey: ApiKey;
  onCancel: () => void;
  onRevoked: (apiKey: ApiKey) => void;
  onSessionExpired: () => void;
}) {
  const [revoking, setRevoking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRevoke() {
    if (revoking) return;
    setRevoking(true);
    setError(null);
    try {
      await revokeApiKey(apiKey.id);
      onRevoked(apiKey);
    } catch (revokeError) {
      if (isSessionExpired(revokeError)) {
        onSessionExpired();
        return;
      }
      setError(revokeError instanceof Error ? revokeError.message : "Couldn't revoke that key right now.");
    } finally {
      setRevoking(false);
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-sm font-semibold wrap-anywhere">
        {apiKey.name} <span className="font-mono font-normal text-muted">({apiKey.prefix}…)</span>
      </p>
      <p className="text-sm leading-relaxed">
        Any app or script using this key stops working right away. Your links and their clicks are not affected.
      </p>
      <p className="text-sm leading-relaxed text-muted">This can&apos;t be undone; you can create a new key instead.</p>
      <FormStatus message={error} tone="error" />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className={buttonClass("secondary", "sm")}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void handleRevoke()}
          disabled={revoking}
          className={`${buttonClass("danger", "sm")} disabled:opacity-70`}
        >
          <TrashIcon width={16} height={16} />
          {revoking ? "Revoking..." : "Revoke key"}
        </button>
      </div>
    </div>
  );
}
