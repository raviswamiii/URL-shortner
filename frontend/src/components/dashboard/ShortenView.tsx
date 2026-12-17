"use client";

import Link from "next/link";
import { useState } from "react";
import { QrCodeButton } from "@/components/qr/QrCodeButton";
import { ArrowRightIcon, CheckIcon, CopyIcon, QrCodeIcon } from "@/components/ui/icons";
import { buttonClass, cardClass, eyebrowClass } from "@/components/ui/styles";
import type { ShortenedLink } from "@/lib/links";
import { CreateLinkForm } from "./CreateLinkForm";
import { useDashboard } from "./DashboardContext";
import { useCopyText } from "./useCopyText";

/** Shorten page: the command bar in a lavender hero, then the link just created, ready to copy. */
export function ShortenView() {
  const { user, tags, linkCreated, handleSessionExpired } = useDashboard();
  const [created, setCreated] = useState<ShortenedLink | null>(null);

  function handleCreated(link: ShortenedLink) {
    setCreated(link);
    linkCreated(link);
  }

  return (
    <div className="space-y-8">
      <section
        aria-labelledby="shorten-heading"
        className="relative isolate overflow-hidden rounded-[2rem] border-2 border-line bg-lavender p-6 shadow-hard sm:p-8 lg:p-10"
      >
        <div aria-hidden="true" className="grid-pattern pointer-events-none absolute inset-0 -z-10" />
        <p
          aria-hidden="true"
          className="absolute top-7 right-7 hidden rotate-[4deg] rounded-xl border-2 border-line bg-accent px-3.5 py-2 text-right font-display text-sm leading-tight font-extrabold tracking-tight text-accent-contrast uppercase shadow-hard-sm xl:block"
        >
          Short links.
          <br />
          Long reach.
        </p>
        <p className={eyebrowClass}>Shorten any link</p>
        <h2
          id="shorten-heading"
          className="mt-4 max-w-2xl font-display text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl"
        >
          Turn long URLs into links worth sharing
        </h2>
        <div className="mt-6 max-w-4xl">
          <CreateLinkForm
            urlInputId="new-link-url"
            defaultExpiryDays={user.default_expiry_days}
            tagSuggestions={tags}
            onCreated={handleCreated}
            onSessionExpired={handleSessionExpired}
          />
        </div>
      </section>

      {created ? <CreatedLinkCard link={created} /> : null}
    </div>
  );
}

/** The link just created: its short URL big enough to read out, with copy, its QR code and a way to all links. */
function CreatedLinkCard({ link }: { link: ShortenedLink }) {
  const { copied, copy } = useCopyText();
  return (
    <section
      aria-labelledby="created-heading"
      className={`${cardClass} flex flex-col gap-5 p-5 shadow-hard motion-safe:animate-rise sm:p-6 md:flex-row md:items-center md:justify-between`}
    >
      <div className="min-w-0">
        <h2 id="created-heading" className="text-xs font-semibold tracking-wide text-muted uppercase">
          Your new short link
        </h2>
        <a
          href={link.short_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block max-w-full rounded-lg border-2 border-line bg-accent/55 px-3 py-1.5 font-mono text-lg font-medium break-all dark:bg-accent/25"
        >
          {link.short_url}
        </a>
        <p className="mt-2 truncate text-sm text-muted" title={link.url}>
          Goes to {link.url}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void copy(link.short_url)}
          className={buttonClass(copied ? "primary" : "secondary", "sm")}
        >
          {copied ? <CheckIcon width={16} height={16} /> : <CopyIcon width={16} height={16} />}
          {copied ? "Copied" : "Copy link"}
        </button>
        <QrCodeButton
          shortUrl={link.short_url}
          status={link.status}
          label={`QR code for ${link.short_code}`}
          className={buttonClass("secondary", "sm")}
        >
          <QrCodeIcon width={16} height={16} />
          QR code
        </QrCodeButton>
        <Link href="/dashboard/links" className={buttonClass("secondary", "sm")}>
          All links
          <ArrowRightIcon width={16} height={16} />
        </Link>
      </div>
    </section>
  );
}
