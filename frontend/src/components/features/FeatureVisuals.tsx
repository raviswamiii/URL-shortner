import type { ReactNode } from "react";
import { ArrowRightIcon, QrCodeIcon } from "@/components/ui/icons";
import { CodeBlock } from "@/components/ui/Code";
import { StatusPill } from "@/components/ui/StatusPill";
import { BreakableUrl } from "@/components/ui/BreakableUrl";

const labelClass = "text-xs font-semibold uppercase tracking-[0.12em] text-muted";

type ExamplePanelProps = {
  title: string;
  badge?: string;
  children: ReactNode;
};

/** Outlined card frame for the example panels. Every panel is labelled as an example. */
function ExamplePanel({ title, badge, children }: ExamplePanelProps) {
  return (
    <figure className="reveal overflow-hidden rounded-3xl border-2 border-line bg-surface shadow-hard-lg">
      {/* flex-wrap: on narrow phones the badge drops under a long title instead of squeezing it. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b-2 border-line px-5 py-4">
        <p className="min-w-0 font-display font-bold wrap-anywhere">
          <BreakableUrl text={title} />
        </p>
        {badge ? (
          <span className="shrink-0 whitespace-nowrap rounded-lg border-2 border-line px-2 py-0.5 text-xs font-semibold">
            {badge}
          </span>
        ) : null}
      </div>
      {children}
      <figcaption className="border-t-2 border-line px-5 py-3 text-xs text-muted">
        Example data for illustration.
      </figcaption>
    </figure>
  );
}

/** "Create" group: a long URL turned into a branded short link. */
export function CreateVisual() {
  return (
    <ExamplePanel title="New short link">
      <div className="p-5">
        <p className={labelClass}>Long URL</p>
        <p className="mt-2 break-all rounded-xl border-2 border-line bg-lavender-soft px-4 py-3 font-mono text-sm text-muted">
          https://shop.example.com/collections/spring-2027/sale?utm_source=newsletter&amp;utm_medium=email
        </p>

        <div aria-hidden="true" className="my-4 flex justify-center text-muted">
          <ArrowRightIcon className="rotate-90" />
        </div>

        <p className={labelClass}>Short link</p>
        <p className="mt-2 rounded-xl border-2 border-line bg-accent px-4 py-3 font-mono text-base font-medium text-accent-contrast wrap-anywhere">
          <BreakableUrl text="go.yourbrand.com/spring-sale" />
        </p>

        <p className="mt-5 flex items-center gap-3 rounded-xl border-2 border-line px-4 py-3 text-sm font-medium">
          <QrCodeIcon width={24} height={24} />
          QR code ready to download
        </p>
      </div>
    </ExamplePanel>
  );
}

const referrers = [
  { source: "Email", share: 38 },
  { source: "Instagram", share: 24 },
  { source: "Direct", share: 17 },
  { source: "LinkedIn", share: 12 },
  { source: "Other", share: 9 },
];

const largestShare = Math.max(...referrers.map((referrer) => referrer.share));

const trackStats = [
  { label: "Clicks", value: "8,214" },
  { label: "Top device", value: "Phone" },
  { label: "Countries", value: "23" },
];

/** "Track" group: headline numbers and a referrer breakdown. */
export function TrackVisual() {
  return (
    <ExamplePanel title="go.yourbrand.com/spring-sale" badge="Last 30 days">
      {/* Label/value rows on phones, where three columns are too narrow; three columns from sm up. */}
      <dl className="grid grid-cols-1 border-b-2 border-line sm:grid-cols-3">
        {trackStats.map((stat, index) => (
          <div
            key={stat.label}
            className={`flex items-baseline justify-between gap-4 px-5 py-3 sm:block sm:py-4 ${
              index > 0 ? "border-t-2 border-line sm:border-t-0 sm:border-l-2" : ""
            }`}
          >
            <dt className={labelClass}>{stat.label}</dt>
            <dd className="font-display text-xl font-bold sm:mt-1 sm:text-2xl">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <div className="p-5">
        <p className={labelClass}>Top referrers</p>
        <ul className="mt-4 space-y-3">
          {referrers.map((referrer, index) => (
            <li key={referrer.source} className="grid grid-cols-[5.5rem_1fr_3rem] items-center gap-3 text-sm">
              <span className="font-medium">{referrer.source}</span>
              <span className="h-6 overflow-hidden rounded-md border-2 border-line bg-lavender-soft">
                <span
                  className={`block h-full border-r-2 border-line ${index === 0 ? "bg-accent" : "bg-lavender"}`}
                  style={{ width: `${(referrer.share / largestShare) * 100}%` }}
                />
              </span>
              <span className="text-right font-mono">{referrer.share}%</span>
            </li>
          ))}
        </ul>
      </div>
    </ExamplePanel>
  );
}

/** "Manage" group: the settings of a live link. */
export function ManageVisual() {
  const rowClass = "grid grid-cols-[6.5rem_1fr] items-center gap-3 px-5 py-3.5";

  return (
    <ExamplePanel title="Link settings">
      <dl className="divide-y divide-line-soft text-sm">
        <div className={rowClass}>
          <dt className={labelClass}>Short link</dt>
          <dd className="min-w-0 font-mono font-medium wrap-anywhere">
            <BreakableUrl text="go.yourbrand.com/spring-sale" />
          </dd>
        </div>
        <div className={rowClass}>
          <dt className={labelClass}>Destination</dt>
          <dd className="min-w-0">
            <span className="block font-mono wrap-anywhere">
              <BreakableUrl text="shop.example.com/sale/summer" />
            </span>
            <span className="text-xs text-muted">Changed from /sale/spring</span>
          </dd>
        </div>
        <div className={rowClass}>
          <dt className={labelClass}>Expires</dt>
          <dd className="font-mono">31 Aug 2027</dd>
        </div>
        <div className={rowClass}>
          <dt className={labelClass}>Tags</dt>
          <dd className="flex flex-wrap gap-1.5">
            <StatusPill tone="neutral">newsletter</StatusPill>
            <StatusPill tone="neutral">spring</StatusPill>
          </dd>
        </div>
        <div className={rowClass}>
          <dt className={labelClass}>Status</dt>
          <dd>
            <StatusPill tone="positive">Active</StatusPill>
          </dd>
        </div>
      </dl>
    </ExamplePanel>
  );
}

const apiRequest = `POST /api/v1/links
Authorization: Bearer YOUR_API_KEY

{ "url": "https://shop.example.com/sale",
  "alias": "spring-sale" }`;

const apiResponse = `201 Created

{ "short_url": "go.yourbrand.com/spring-sale",
  "tags": [], "expires_at": null }`;

/** "API" group: a create-link request and its response. */
export function ApiVisual() {
  return (
    <ExamplePanel title="Create a link" badge="REST API">
      <div className="space-y-4 p-5">
        <CodeBlock label="Request" code={apiRequest} />
        <CodeBlock label="Response" code={apiResponse} />
      </div>
    </ExamplePanel>
  );
}
