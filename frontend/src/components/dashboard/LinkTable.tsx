"use client";

import { useEffect, useRef, useState } from "react";
import { StatusPill } from "@/components/ui/StatusPill";
import { CheckIcon, CopyIcon, PencilIcon, TrashIcon } from "@/components/ui/icons";
import { describeLinkStatus, formatDate } from "@/lib/expiry";
import type { ShortenedLink } from "@/lib/links";

type LinkActions = {
  onEdit: (link: ShortenedLink) => void;
  onDelete: (link: ShortenedLink) => void;
};

type LinkTableProps = LinkActions & {
  links: ShortenedLink[];
  /** Id of a link created a moment ago, highlighted so it is easy to spot. */
  newLinkId: number | null;
  /** True while the next page or filter loads: rows stay, dimmed. */
  busy: boolean;
};

const headCellClass = "px-5 py-3 font-semibold";
// The links card is a container: below 56rem each row stacks into a block, from 56rem it is a table row.
const cellClass = "block @4xl:table-cell @4xl:px-5 @4xl:py-4 @4xl:align-middle";
const smallIconButtonClass =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-lg border-2 border-line bg-surface text-foreground shadow-hard-sm transition-[translate,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-hard active:translate-y-0 active:shadow-none";

/** Host and the rest of a URL, for showing them at different weights. */
function splitUrl(value: string): { host: string; rest: string } {
  try {
    const url = new URL(value);
    const rest = `${url.pathname}${url.search}${url.hash}`;
    return { host: url.host, rest: rest === "/" ? "" : rest };
  } catch {
    return { host: value, rest: "" };
  }
}

/**
 * The saved links as a table: short link, destination, tags, status, date and actions. Needs an
 * `@container` ancestor (the links card): when that is narrower than 56rem (phones, tablets, small
 * laptops beside the sidebar) each row stacks into a compact block instead of scrolling sideways.
 */
export function LinkTable({ links, newLinkId, busy, onEdit, onDelete }: LinkTableProps) {
  return (
    <table
      aria-busy={busy}
      className={`block w-full text-left text-sm transition-opacity @4xl:table ${busy ? "opacity-60" : ""}`}
    >
      <thead className="hidden border-b-2 border-line bg-lavender-soft text-xs tracking-wide text-muted uppercase @4xl:table-header-group">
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
      <tbody className="block divide-y-2 divide-line-soft @4xl:table-row-group">
        {links.map((link) => (
          <LinkRow key={link.id} link={link} isNew={link.id === newLinkId} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </tbody>
    </table>
  );
}

function LinkRow({ link, isNew, onEdit, onDelete }: LinkActions & { link: ShortenedLink; isNew: boolean }) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const status = describeLinkStatus(link.status, link.expires_at);
  const isExpired = link.status === "expired";
  const destination = splitUrl(link.url);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(link.short_url);
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be blocked; the short link stays visible and selectable.
      setCopied(false);
    }
  }

  return (
    <tr
      className={`relative block px-4 py-4 transition-colors hover:bg-lavender-soft/60 @4xl:table-row @4xl:p-0 ${
        isNew ? "bg-accent/15 motion-safe:animate-rise" : ""
      }`}
    >
      <td className={`${cellClass} pr-32 @4xl:pr-5`}>
        <a
          href={link.short_url}
          target="_blank"
          rel="noopener noreferrer"
          title={link.short_url}
          className={`inline-flex max-w-full items-center rounded-lg border-2 border-line px-2.5 py-1 font-mono text-sm font-medium break-all @4xl:break-normal @4xl:whitespace-nowrap ${
            isExpired ? "bg-pink/45 line-through dark:bg-pink/20" : "bg-accent/55 dark:bg-accent/25"
          }`}
        >
          {link.short_code}
        </a>
      </td>
      <td className={`${cellClass} mt-2 @4xl:mt-0`}>
        <span className="sr-only @4xl:hidden">Redirects to </span>
        <span className="block truncate font-semibold @4xl:max-w-[18rem]" title={link.url}>
          {destination.host}
        </span>
        {destination.rest ? (
          <span className="block truncate font-mono text-xs text-muted @4xl:max-w-[18rem]" title={link.url}>
            {destination.rest}
          </span>
        ) : null}
      </td>
      {/* With no tags the stacked layout drops the cell, so no empty gap; the table shows a dash. */}
      <td
        className={
          link.tags.length > 0
            ? `${cellClass} mt-3 @4xl:mt-0`
            : "hidden @4xl:table-cell @4xl:px-5 @4xl:py-4 @4xl:align-middle"
        }
      >
        {link.tags.length > 0 ? (
          <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
            {link.tags.map((tag) => (
              <li key={tag} className="rounded-full bg-lavender px-2.5 py-0.5 text-xs font-semibold">
                #{tag}
              </li>
            ))}
          </ul>
        ) : (
          <span className="hidden text-muted @4xl:inline">—</span>
        )}
      </td>
      <td className={`${cellClass} mt-3 mr-3 inline-block @4xl:mt-0 @4xl:mr-0`}>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
      </td>
      <td className={`${cellClass} mt-3 inline-block text-xs whitespace-nowrap text-muted @4xl:mt-0 @4xl:text-sm`}>
        <span className="@4xl:hidden">Created </span>
        {formatDate(link.created_at)}
        {link.updated_at ? <span className="block text-xs">Edited {formatDate(link.updated_at)}</span> : null}
      </td>
      <td className="absolute top-4 right-4 @4xl:static @4xl:table-cell @4xl:px-5 @4xl:py-4 @4xl:align-middle">
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label={copied ? `Copied ${link.short_code}` : `Copy ${link.short_code}`}
            title={copied ? "Copied" : "Copy short link"}
            className={`${smallIconButtonClass} ${copied ? "bg-accent text-accent-contrast" : ""}`}
          >
            {copied ? <CheckIcon width={16} height={16} /> : <CopyIcon width={16} height={16} />}
          </button>
          <button
            type="button"
            onClick={() => onEdit(link)}
            aria-label={`Edit ${link.short_code}`}
            title="Edit"
            className={smallIconButtonClass}
          >
            <PencilIcon width={16} height={16} />
          </button>
          <button
            type="button"
            onClick={() => onDelete(link)}
            aria-label={`Delete ${link.short_code}`}
            title="Delete"
            className={`${smallIconButtonClass} hover:bg-pink hover:text-accent-contrast`}
          >
            <TrashIcon width={16} height={16} />
          </button>
        </div>
      </td>
    </tr>
  );
}
