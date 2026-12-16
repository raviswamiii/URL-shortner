"use client";

import { useEffect, useRef, useState } from "react";
import { BreakableUrl } from "@/components/ui/BreakableUrl";
import { StatusPill } from "@/components/ui/StatusPill";
import { CheckIcon, CopyIcon, PencilIcon, TrashIcon } from "@/components/ui/icons";
import { buttonClass, cardClass } from "@/components/ui/styles";
import { describeLinkStatus, formatDate } from "@/lib/expiry";
import type { ShortenedLink } from "@/lib/links";

type LinkCardProps = {
  link: ShortenedLink;
  onEdit: (link: ShortenedLink) => void;
  onDelete: (link: ShortenedLink) => void;
};

/** One saved link: its short URL, destination, tags and status, with copy, edit and delete actions. */
export function LinkCard({ link, onEdit, onDelete }: LinkCardProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const status = describeLinkStatus(link.status, link.expires_at);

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
      // Clipboard access can be blocked; the link stays visible and selectable on the card.
      setCopied(false);
    }
  }

  return (
    <li className={`${cardClass} flex flex-col gap-4 p-5 shadow-hard-sm lg:flex-row lg:items-start lg:justify-between`}>
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={link.short_url}
            target="_blank"
            rel="noopener noreferrer"
            className="min-w-0 font-mono text-base font-semibold text-foreground underline decoration-accent decoration-2 underline-offset-4 wrap-anywhere"
          >
            <BreakableUrl text={link.short_url} />
          </a>
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
        </div>
        <p className="font-mono text-xs text-muted wrap-anywhere">{link.url}</p>
        {link.tags.length > 0 ? (
          <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
            {link.tags.map((tag) => (
              <li key={tag} className="rounded-full border-2 border-line bg-lavender px-2 py-0.5 text-xs font-semibold">
                {tag}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-xs text-muted">
          Created {formatDate(link.created_at)}
          {link.updated_at ? ` · Edited ${formatDate(link.updated_at)}` : ""}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button type="button" onClick={() => void handleCopy()} className={buttonClass("secondary", "sm")}>
          {copied ? <CheckIcon width={16} height={16} /> : <CopyIcon width={16} height={16} />}
          {copied ? "Copied" : "Copy"}
        </button>
        <button
          type="button"
          onClick={() => onEdit(link)}
          aria-label={`Edit ${link.short_code}`}
          className={buttonClass("secondary", "sm")}
        >
          <PencilIcon width={16} height={16} />
          Edit
        </button>
        <button
          type="button"
          onClick={() => onDelete(link)}
          aria-label={`Delete ${link.short_code}`}
          className={buttonClass("secondary", "sm")}
        >
          <TrashIcon width={16} height={16} />
          Delete
        </button>
      </div>
    </li>
  );
}
