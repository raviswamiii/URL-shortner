"use client";

import { useState } from "react";
import { FormStatus } from "@/components/forms/fields";
import { Dialog } from "@/components/ui/Dialog";
import { TrashIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { isSessionExpired } from "@/lib/api";
import { removeDomain, type BrandedDomain } from "@/lib/domains";

type RemoveDomainDialogProps = {
  /** The domain to remove; null keeps the dialog closed. */
  domain: BrandedDomain | null;
  onClose: () => void;
  onRemoved: (domain: BrandedDomain) => void;
  onSessionExpired: () => void;
};

/** Confirms removing a domain, saying how many links stop working with it. */
export function RemoveDomainDialog({ domain, onClose, onRemoved, onSessionExpired }: RemoveDomainDialogProps) {
  return (
    <Dialog open={domain !== null} onClose={onClose} title="Remove this domain?">
      {domain ? (
        <RemoveConfirmation domain={domain} onCancel={onClose} onRemoved={onRemoved} onSessionExpired={onSessionExpired} />
      ) : null}
    </Dialog>
  );
}

function RemoveConfirmation({
  domain,
  onCancel,
  onRemoved,
  onSessionExpired,
}: {
  domain: BrandedDomain;
  onCancel: () => void;
  onRemoved: (domain: BrandedDomain) => void;
  onSessionExpired: () => void;
}) {
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = domain.link_count;

  async function handleRemove() {
    if (removing) return;
    setRemoving(true);
    setError(null);
    try {
      await removeDomain(domain.id);
      onRemoved(domain);
    } catch (removeError) {
      if (isSessionExpired(removeError)) {
        onSessionExpired();
        return;
      }
      setError(removeError instanceof Error ? removeError.message : "Couldn't remove that domain right now.");
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="space-y-5">
      <p className="font-mono text-sm font-semibold wrap-anywhere">{domain.hostname}</p>
      <p className="text-sm leading-relaxed">
        {count === 0
          ? "No links use this domain."
          : count === 1
            ? "Its 1 short link stops working right away and is deleted."
            : `All ${count} of its short links stop working right away and are deleted.`}
      </p>
      <p className="text-sm leading-relaxed text-muted">
        Adding the domain again later starts fresh: deleted links don&apos;t come back. You can remove its DNS records
        afterwards. This can&apos;t be undone.
      </p>
      <FormStatus message={error} tone="error" />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className={buttonClass("secondary", "sm")}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void handleRemove()}
          disabled={removing}
          className={`${buttonClass("danger", "sm")} disabled:opacity-70`}
        >
          <TrashIcon width={16} height={16} />
          {removing ? "Removing..." : "Remove domain"}
        </button>
      </div>
    </div>
  );
}
