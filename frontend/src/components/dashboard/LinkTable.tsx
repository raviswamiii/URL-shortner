"use client";

import Link from "next/link";
import { QrCodeButton } from "@/components/qr/QrCodeButton";
import { StatusPill } from "@/components/ui/StatusPill";
import { ChartIcon, CheckIcon, CopyIcon, PencilIcon, QrCodeIcon, TrashIcon } from "@/components/ui/icons";
import { describeLinkStatus, formatDate } from "@/lib/expiry";
import type { LinkItemProps, LinkListProps } from "./LinkList";
import { analyticsHref, formatClicks, splitUrl, TagList } from "./linkDisplay";
import { useCopyText } from "./useCopyText";

const headCellClass = "px-4 py-3 font-semibold";
const cellClass = "px-4 py-4 align-middle";
const iconActionClass =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-lg border-2 border-line text-foreground shadow-hard-sm transition-[translate,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-hard active:translate-y-0 active:shadow-none";

/**
 * The saved links as a table (short link, destination, tags, status, date, actions), for wide
 * link cards. `LinkList` shows `LinkCard`s instead when the card is narrow.
 */
export function LinkTable({ links, newLinkId, onEdit, onDelete }: Omit<LinkListProps, "busy">) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="border-b-2 border-line bg-lavender-soft text-xs tracking-wide text-muted uppercase">
        <tr>
          <th scope="col" className={headCellClass}>
            Short link
          </th>
          <th scope="col" className={headCellClass}>
            Destination
          </th>
          <th scope="col" className={headCellClass}>
            Tags
          </th>
          <th scope="col" className={headCellClass}>
            Status
          </th>
          <th scope="col" className={headCellClass}>
            Created
          </th>
          <th scope="col" className={headCellClass}>
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody className="divide-y-2 divide-line-soft">
        {links.map((link) => (
          <LinkRow key={link.id} link={link} isNew={link.id === newLinkId} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </tbody>
    </table>
  );
}

function LinkRow({ link, isNew, onEdit, onDelete }: LinkItemProps) {
  const { copied, copy } = useCopyText();
  const status = describeLinkStatus(link.status, link.expires_at);
  // Expired and disabled links no longer redirect; only active ones can be edited.
  const isStopped = link.status === "expired" || link.status === "disabled";
  const canEdit = link.status !== "disabled";
  const destination = splitUrl(link.url);

  return (
    <tr
      className={`transition-colors hover:bg-lavender-soft/60 ${isNew ? "bg-accent/15 motion-safe:animate-rise" : ""}`}
    >
      {/* The column keeps room for a short alias (~13 characters); longer ones wrap. */}
      <td className={`${cellClass} min-w-40`}>
        <a
          href={link.short_url}
          target="_blank"
          rel="noopener noreferrer"
          title={link.short_url}
          className={`inline-flex max-w-[12rem] items-center rounded-lg border-2 border-line px-2.5 py-1 font-mono text-sm font-medium break-all ${
            isStopped ? "bg-pink/45 line-through dark:bg-pink/20" : "bg-accent/55 dark:bg-accent/25"
          }`}
        >
          {link.short_code}
        </a>
      </td>
      <td className={`${cellClass} w-full max-w-0`}>
        <span className="block truncate font-semibold" title={link.url}>
          {destination.host}
        </span>
        {destination.rest ? (
          <span className="block truncate font-mono text-xs text-muted" title={link.url}>
            {destination.rest}
          </span>
        ) : null}
      </td>
      <td className={cellClass}>
        <TagList tags={link.tags} empty={<span className="text-muted">—</span>} />
      </td>
      <td className={`${cellClass} whitespace-nowrap`}>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
        <Link
          href={analyticsHref(link.id)}
          aria-label={`${formatClicks(link.click_count)}: open the analytics for ${link.short_code}`}
          className="mt-1 block w-fit whitespace-nowrap text-xs text-muted underline decoration-line-soft decoration-2 underline-offset-2 transition-colors hover:text-foreground hover:decoration-foreground"
        >
          {formatClicks(link.click_count)}
        </Link>
      </td>
      <td className={`${cellClass} whitespace-nowrap text-muted`}>
        {formatDate(link.created_at)}
        {link.updated_at ? <span className="block text-xs">Edited {formatDate(link.updated_at)}</span> : null}
      </td>
      <td className={cellClass}>
        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            onClick={() => void copy(link.short_url)}
            aria-label={copied ? `Copied ${link.short_code}` : `Copy ${link.short_code}`}
            title={copied ? "Copied" : "Copy short link"}
            className={`${iconActionClass} ${copied ? "bg-accent text-accent-contrast" : "bg-surface"}`}
          >
            {copied ? <CheckIcon width={16} height={16} /> : <CopyIcon width={16} height={16} />}
          </button>
          <QrCodeButton
            shortUrl={link.short_url}
            status={link.status}
            label={`QR code for ${link.short_code}`}
            title="QR code"
            className={`${iconActionClass} bg-surface`}
          >
            <QrCodeIcon width={16} height={16} />
          </QrCodeButton>
          <Link
            href={analyticsHref(link.id)}
            aria-label={`Analytics for ${link.short_code}`}
            title="Analytics"
            className={`${iconActionClass} bg-surface`}
          >
            <ChartIcon width={16} height={16} />
          </Link>
          {canEdit ? (
            <button
              type="button"
              onClick={() => onEdit(link)}
              aria-label={`Edit ${link.short_code}`}
              title="Edit"
              className={`${iconActionClass} bg-surface`}
            >
              <PencilIcon width={16} height={16} />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onDelete(link)}
            aria-label={`Delete ${link.short_code}`}
            title="Delete"
            className={`${iconActionClass} bg-surface hover:bg-pink hover:text-accent-contrast`}
          >
            <TrashIcon width={16} height={16} />
          </button>
        </div>
      </td>
    </tr>
  );
}
