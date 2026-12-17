import type { PendingAction } from "@/components/panel/ConfirmDialog";
import { deleteLink, disableLink, enableLink, type AdminLink } from "@/lib/admin";

function ShortUrl({ link }: { link: AdminLink }) {
  return <strong className="break-all text-foreground">{link.short_url}</strong>;
}

export function disableLinkAction(link: AdminLink): PendingAction {
  return {
    title: "Disable this link?",
    description: (
      <>
        <p>
          <ShortUrl link={link} /> stops redirecting at once. Visitors see a page saying it was disabled for breaking
          the acceptable use policy.
        </p>
        <p>The owner still sees it in their dashboard, marked as disabled, and can&apos;t edit or re-enable it.</p>
      </>
    ),
    confirmLabel: "Disable link",
    tone: "danger",
    run: async () => {
      await disableLink(link.id);
      return `Disabled ${link.short_url}.`;
    },
  };
}

export function enableLinkAction(link: AdminLink): PendingAction {
  return {
    title: "Enable this link again?",
    description: (
      <p>
        <ShortUrl link={link} /> redirects again, unless it has expired or its owner&apos;s account is blocked or
        deleted.
      </p>
    ),
    confirmLabel: "Enable link",
    tone: "primary",
    run: async () => {
      await enableLink(link.id);
      return `Enabled ${link.short_url}.`;
    },
  };
}

export function deleteLinkAction(link: AdminLink): PendingAction {
  return {
    title: "Delete this link?",
    description: (
      <>
        <p>
          <ShortUrl link={link} /> stops redirecting and leaves its owner&apos;s dashboard. The short code is never
          given out again.
        </p>
        <p>The panel can&apos;t undo this.</p>
      </>
    ),
    confirmLabel: "Delete link",
    tone: "danger",
    run: async () => {
      await deleteLink(link.id);
      return `Deleted ${link.short_url}.`;
    },
  };
}
