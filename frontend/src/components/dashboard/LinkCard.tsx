"use client";

import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { QrCodeButton } from "@/components/qr/QrCodeButton";
import { StatusPill } from "@/components/ui/StatusPill";
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  ExternalLinkIcon,
  GlobeIcon,
  PencilIcon,
  QrCodeIcon,
  TagIcon,
  TrashIcon,
  type IconProps,
} from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { describeLinkStatus, formatDate } from "@/lib/expiry";
import type { LinkItemProps } from "./LinkList";
import { analyticsHref, formatClicks, splitUrl, TagList } from "./linkDisplay";
import { useCopyText } from "./useCopyText";

/** Bottom row buttons: the `buttonClass` look, narrower so three fit on a phone. */
const cardActionClass =
  "inline-flex h-10 min-w-0 items-center [&>svg]:shrink-0 justify-center gap-1.5 rounded-xl border-2 border-line bg-surface px-2 font-display text-sm font-semibold text-foreground shadow-hard-sm transition-[translate,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-hard active:translate-y-0 active:shadow-none";

/**
 * One saved link as a card, for narrow link lists: a lavender header with the short URL and a
 * Copy button, labelled tiles for destination, status, tags and dates, then Open / QR code / Edit / Delete.
 */
export function LinkCard({ link, isNew, onEdit, onDelete }: LinkItemProps) {
  const { copied, copy } = useCopyText();
  const status = describeLinkStatus(link.status, link.expires_at);
  // Expired and disabled links no longer redirect; only active ones can be edited.
  const isStopped = link.status === "expired" || link.status === "disabled";
  const canEdit = link.status !== "disabled";
  const destination = splitUrl(link.url);

  return (
    <article
      aria-label={`Short link ${link.short_code}`}
      className={`rounded-2xl border-2 border-line bg-surface p-3 shadow-hard-sm ${
        isNew ? "ring-4 ring-accent motion-safe:animate-rise" : ""
      }`}
    >
      <header
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-line p-4 ${
          isStopped ? "bg-pink/45 dark:bg-pink/20" : "bg-lavender"
        }`}
      >
        {/* At least 8rem for the alias: when that and the button do not fit side by side, the button wraps below. */}
        <div className="min-w-32 flex-1">
          <a
            href={link.short_url}
            target="_blank"
            rel="noopener noreferrer"
            title={link.short_url}
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-muted transition-colors hover:text-foreground"
          >
            Short URL
            <ExternalLinkIcon width={14} height={14} />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <p className={`mt-0.5 font-mono text-xl font-semibold break-all ${isStopped ? "line-through" : ""}`}>
            {link.short_code}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void copy(link.short_url)}
          aria-label={copied ? `Copied ${link.short_code}` : `Copy ${link.short_code}`}
          className={`${buttonClass("primary", "sm")} shrink-0`}
        >
          {copied ? <CheckIcon width={16} height={16} /> : <CopyIcon width={16} height={16} />}
          {copied ? "Copied" : "Copy link"}
        </button>
      </header>

      <dl className="mt-3 grid grid-cols-1 gap-3 @md:grid-cols-2">
        <InfoTile icon={GlobeIcon} label="Destination">
          <span className="block truncate font-semibold" title={link.url}>
            {destination.host}
          </span>
          {destination.rest ? (
            <span className="block truncate font-mono text-xs text-muted" title={link.url}>
              {destination.rest}
            </span>
          ) : null}
        </InfoTile>
        <InfoTile icon={ClockIcon} label="Status">
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          <Link
            href={analyticsHref(link.id)}
            aria-label={`${formatClicks(link.click_count)}: open the analytics for ${link.short_code}`}
            className="mt-1 block w-fit text-xs text-muted underline decoration-line-soft decoration-2 underline-offset-2 transition-colors hover:text-foreground hover:decoration-foreground"
          >
            {formatClicks(link.click_count)}
          </Link>
        </InfoTile>
        <InfoTile icon={TagIcon} label="Tags">
          <TagList tags={link.tags} empty={<span className="text-muted">No tags</span>} />
        </InfoTile>
        <InfoTile icon={CalendarIcon} label="Created">
          <span className="font-semibold">{formatDate(link.created_at)}</span>
          {link.updated_at ? (
            <span className="block text-xs text-muted">Edited {formatDate(link.updated_at)}</span>
          ) : null}
        </InfoTile>
      </dl>

      <div className={`mt-3 grid gap-2 ${canEdit ? "grid-cols-2 @sm:grid-cols-4" : "grid-cols-2 @sm:grid-cols-3"}`}>
        <a
          href={link.short_url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${link.short_code} in a new tab`}
          className={cardActionClass}
        >
          <ExternalLinkIcon width={16} height={16} />
          Open
        </a>
        <QrCodeButton
          shortUrl={link.short_url}
          status={link.status}
          label={`QR code for ${link.short_code}`}
          className={cardActionClass}
        >
          <QrCodeIcon width={16} height={16} />
          QR code
        </QrCodeButton>
        {canEdit ? (
          <button
            type="button"
            onClick={() => onEdit(link)}
            aria-label={`Edit ${link.short_code}`}
            className={cardActionClass}
          >
            <PencilIcon width={16} height={16} />
            Edit
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => onDelete(link)}
          aria-label={`Delete ${link.short_code}`}
          className={`${cardActionClass} hover:bg-pink hover:text-accent-contrast ${canEdit ? "" : "col-span-2 @sm:col-span-1"}`}
        >
          <TrashIcon width={16} height={16} />
          Delete
        </button>
      </div>
    </article>
  );
}

/** A labelled value with an icon square, like the stat tiles. */
function InfoTile({
  icon: Icon,
  label,
  children,
}: {
  icon: ComponentType<IconProps>;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border-2 border-line-soft p-3">
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-lg border-2 border-line bg-lavender-soft"
      >
        <Icon width={18} height={18} />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-semibold text-muted">{label}</dt>
        <dd className="mt-1 text-sm">{children}</dd>
      </div>
    </div>
  );
}
