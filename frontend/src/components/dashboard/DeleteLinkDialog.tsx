"use client";

import { useState } from "react";
import { FormStatus } from "@/components/forms/fields";
import { Dialog } from "@/components/ui/Dialog";
import { TrashIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { isSessionExpired } from "@/lib/api";
import { deleteLink, type ShortenedLink } from "@/lib/links";

type DeleteLinkDialogProps = {
  /** The link to delete; null keeps the dialog closed. */
  link: ShortenedLink | null;
  onClose: () => void;
  onDeleted: (link: ShortenedLink) => void;
  onSessionExpired: () => void;
};

/** Asks for confirmation before deleting a link, and explains what happens to its short URL. */
export function DeleteLinkDialog({ link, onClose, onDeleted, onSessionExpired }: DeleteLinkDialogProps) {
  return (
    <Dialog open={link !== null} onClose={onClose} title="Delete this link?">
      {link ? (
        <DeleteConfirmation link={link} onCancel={onClose} onDeleted={onDeleted} onSessionExpired={onSessionExpired} />
      ) : null}
    </Dialog>
  );
}

function DeleteConfirmation({
  link,
  onCancel,
  onDeleted,
  onSessionExpired,
}: {
  link: ShortenedLink;
  onCancel: () => void;
  onDeleted: (link: ShortenedLink) => void;
  onSessionExpired: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteLink(link.id);
      onDeleted(link);
    } catch (deleteError) {
      if (isSessionExpired(deleteError)) {
        onSessionExpired();
        return;
      }
      setError(deleteError instanceof Error ? deleteError.message : "Couldn't delete that link right now.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <p className="font-mono text-sm font-semibold wrap-anywhere">{link.short_url}</p>
      <p className="text-sm leading-relaxed text-muted">
        Anyone who opens this short link will see a page saying it was deleted. Its alias stays reserved, so
        nobody else can take over the address. This can&apos;t be undone.
      </p>
      <FormStatus message={error} tone="error" />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className={buttonClass("secondary", "sm")}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void handleDelete()}
          disabled={deleting}
          className={`${buttonClass("danger", "sm")} disabled:opacity-70`}
        >
          <TrashIcon width={16} height={16} />
          {deleting ? "Deleting..." : "Delete link"}
        </button>
      </div>
    </div>
  );
}
