"use client";

import { useState, type ReactNode } from "react";
import { useCopyText } from "@/components/dashboard/useCopyText";
import { CheckIcon, CopyIcon, RepeatIcon, TrashIcon } from "@/components/ui/icons";
import { StatusPill } from "@/components/ui/StatusPill";
import { buttonClass, cardClass } from "@/components/ui/styles";
import { siteConfig } from "@/config/site";
import { isSessionExpired } from "@/lib/api";
import { verifyDomain, type BrandedDomain, type DnsRecord } from "@/lib/domains";
import { formatDate } from "@/lib/expiry";
import { DomainRedirectsForm } from "./DomainRedirectsForm";

type DomainCardProps = {
  domain: BrandedDomain;
  onChange: (domain: BrandedDomain) => void;
  onRemove: (domain: BrandedDomain) => void;
  onSessionExpired: () => void;
};

function formatCheckTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function linkCountText(count: number): string {
  return count === 1 ? "1 link" : `${count} links`;
}

/** One domain: its status, the two DNS records with copy buttons, its redirects, "Check now" and "Remove". */
export function DomainCard({ domain, onChange, onRemove, onSessionExpired }: DomainCardProps) {
  const [checking, setChecking] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const verified = domain.status === "verified";
  const headingId = `domain-${domain.id}-name`;

  async function handleCheck() {
    if (checking) return;
    setChecking(true);
    setRequestError(null);
    try {
      onChange(await verifyDomain(domain.id));
    } catch (error) {
      if (isSessionExpired(error)) {
        onSessionExpired();
        return;
      }
      setRequestError(error instanceof Error ? error.message : "Couldn't check that domain right now.");
    } finally {
      setChecking(false);
    }
  }

  const checkMessage = requestError ?? domain.last_check_error;

  return (
    <article aria-labelledby={headingId} className={`${cardClass} p-5 shadow-hard sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={headingId} className="font-mono text-lg font-semibold wrap-anywhere">
            {domain.hostname}
          </h3>
          <p className="mt-1 text-sm text-muted">
            {verified && domain.verified_at
              ? `Verified ${formatDate(domain.verified_at)} · ${linkCountText(domain.link_count)}`
              : `Added ${formatDate(domain.created_at)} · waiting for the TXT record`}
          </p>
        </div>
        <StatusPill tone={verified ? "positive" : "neutral"}>{verified ? "Verified" : "Pending verification"}</StatusPill>
      </div>

      <ol className="mt-5 space-y-5">
        <RecordStep
          step={1}
          title={verified ? "Ownership proven" : "Prove you own it"}
          done={verified}
          record={domain.verification_record}
        >
          {verified
            ? "Keep this TXT record while you use the domain."
            : "Add this TXT record at your DNS provider, then select Check now."}
        </RecordStep>
        <RecordStep step={2} title={`Send visits to ${siteConfig.name}`} record={domain.routing_record}>
          Add this CNAME record so short links on the domain reach us. For a root domain without a subdomain, use an
          ALIAS or ANAME record if your provider offers one.
        </RecordStep>
      </ol>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        Some DNS providers add your domain to the name for you. If yours does, enter only the part before it.
      </p>

      {!verified ? (
        <div role="status" aria-live="polite" className="mt-4 text-sm">
          {checkMessage ? (
            <p className="rounded-xl border-2 border-line bg-pink/30 p-3 dark:bg-pink/15">
              {checkMessage}
              {!requestError && domain.last_checked_at ? (
                <span className="mt-1 block text-xs text-muted">
                  Last checked {formatCheckTime(domain.last_checked_at)}
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
      ) : null}

      <DomainRedirectsForm domain={domain} onChange={onChange} onSessionExpired={onSessionExpired} />

      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() => onRemove(domain)}
          className={`${buttonClass("secondary", "sm")} hover:bg-pink hover:text-accent-contrast`}
        >
          <TrashIcon width={16} height={16} />
          Remove
        </button>
        {!verified ? (
          <button
            type="button"
            onClick={() => void handleCheck()}
            disabled={checking}
            className={`${buttonClass("primary", "sm")} disabled:opacity-70`}
          >
            <RepeatIcon width={16} height={16} />
            {checking ? "Checking..." : "Check now"}
          </button>
        ) : null}
      </div>
    </article>
  );
}

function RecordStep({
  step,
  title,
  done = false,
  record,
  children,
}: {
  step: number;
  title: string;
  done?: boolean;
  record: DnsRecord;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden="true"
        className={`grid size-7 shrink-0 place-items-center rounded-full border-2 border-line text-xs font-bold ${
          done ? "bg-accent text-accent-contrast" : "bg-lavender"
        }`}
      >
        {done ? <CheckIcon width={14} height={14} strokeWidth={3} /> : step}
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="font-semibold">{title}</h4>
        <p className="mt-1 text-sm leading-relaxed text-muted">{children}</p>
        <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 rounded-2xl border-2 border-line bg-lavender-soft/60 p-3 text-sm">
          <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Type</dt>
          <dd className="font-mono">{record.type}</dd>
          <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Name</dt>
          <dd>
            <CopyValue value={record.name} what={`${record.type} record name`} />
          </dd>
          <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Value</dt>
          <dd>
            <CopyValue value={record.value} what={`${record.type} record value`} />
          </dd>
        </dl>
      </div>
    </li>
  );
}

function CopyValue({ value, what }: { value: string; what: string }) {
  const { copied, copy } = useCopyText();
  return (
    <div className="flex items-center gap-2">
      <code className="min-w-0 flex-1 font-mono break-all">{value}</code>
      <button
        type="button"
        onClick={() => void copy(value)}
        aria-label={copied ? `Copied the ${what}` : `Copy the ${what}`}
        title={copied ? "Copied" : "Copy"}
        className={`grid size-8 shrink-0 place-items-center rounded-lg border-2 border-line shadow-hard-sm transition-colors ${
          copied ? "bg-accent text-accent-contrast" : "bg-surface hover:bg-lavender"
        }`}
      >
        {copied ? <CheckIcon width={14} height={14} /> : <CopyIcon width={14} height={14} />}
      </button>
    </div>
  );
}
