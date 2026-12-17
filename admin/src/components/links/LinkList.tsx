import Link from "next/link";
import type { PendingAction } from "@/components/panel/ConfirmDialog";
import { LinkStatusPill } from "@/components/panel/pills";
import { buttonClass } from "@/components/ui/styles";
import type { AdminLink } from "@/lib/admin";
import { LINK_STATUSES, formatClicks, formatDate, ownerStopReason } from "@/lib/format";
import { deleteLinkAction, disableLinkAction, enableLinkAction } from "./linkActions";

type LinkListProps = {
  links: AdminLink[];
  /** Show who owns each link (the all-links page); an account's own page leaves it out. */
  showOwner: boolean;
  onAction: (action: PendingAction) => void;
};

/**
 * Links with what visitors get right now. A link that is fine on its own but whose owner is
 * blocked or deleted says so, since that is why it stopped.
 */
export function LinkList({ links, showOwner, onAction }: LinkListProps) {
  return (
    <ul className="divide-y-2 divide-line-soft">
      {links.map((link) => (
        <LinkRow key={link.id} link={link} showOwner={showOwner} onAction={onAction} />
      ))}
    </ul>
  );
}

function LinkRow({ link, showOwner, onAction }: { link: AdminLink; showOwner: boolean; onAction: LinkListProps["onAction"] }) {
  const ownerReason = ownerStopReason(link);
  // A link stopped for its owner can also be expired on its own; say so, or enabling it later surprises.
  const ownStatusNote =
    link.effective_status !== link.status && link.status !== "active"
      ? `Its own status: ${LINK_STATUSES[link.status].label.toLowerCase()}.`
      : null;

  return (
    <li className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:gap-6">
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-sm font-semibold" title={link.short_url}>
          {link.short_url}
        </p>
        {/* Plain text on purpose: moderators reviewing a reported link shouldn't open it by accident. */}
        <p className="truncate text-sm text-muted" title={link.url}>
          {link.url}
        </p>
        {link.tags.length > 0 ? (
          <ul aria-label="Tags" className="mt-2 flex flex-wrap gap-1.5">
            {link.tags.map((tag) => (
              <li key={tag} className="rounded-full bg-lavender px-2 py-0.5 text-xs font-semibold">
                {tag}
              </li>
            ))}
          </ul>
        ) : null}
        {showOwner ? (
          <p className="mt-1 truncate text-xs text-muted">
            Owner:{" "}
            {link.owner ? (
              <Link href={`/users/${link.owner.id}`} className="font-semibold text-foreground underline underline-offset-4">
                {link.owner.email}
              </Link>
            ) : (
              "no account (made while signed out)"
            )}
          </p>
        ) : null}
      </div>
      <div className="space-y-1 lg:w-48">
        <LinkStatusPill status={link.effective_status} />
        {ownerReason ? <p className="text-xs text-muted">{ownerReason}</p> : null}
        {ownStatusNote ? <p className="text-xs text-muted">{ownStatusNote}</p> : null}
      </div>
      <div className="text-xs text-muted lg:w-32">
        <p>Created {formatDate(link.created_at)}</p>
        <p>{link.expires_at ? `Ends ${formatDate(link.expires_at)}` : "No end date"}</p>
        <p className="font-semibold text-foreground">{formatClicks(link.click_count)}</p>
      </div>
      <LinkActions link={link} onAction={onAction} />
    </li>
  );
}

function LinkActions({ link, onAction }: { link: AdminLink; onAction: LinkListProps["onAction"] }) {
  if (link.status === "deleted") {
    return <p className="text-xs text-muted lg:w-44 lg:text-right">Deleted {formatDate(link.deleted_at)}</p>;
  }
  return (
    <div className="flex flex-wrap gap-2 lg:w-44 lg:justify-end">
      {link.status === "disabled" ? (
        <button type="button" onClick={() => onAction(enableLinkAction(link))} className={buttonClass("secondary", "sm")}>
          Enable
        </button>
      ) : (
        <button type="button" onClick={() => onAction(disableLinkAction(link))} className={buttonClass("secondary", "sm")}>
          Disable
        </button>
      )}
      <button type="button" onClick={() => onAction(deleteLinkAction(link))} className={buttonClass("danger", "sm")}>
        Delete
      </button>
    </div>
  );
}
