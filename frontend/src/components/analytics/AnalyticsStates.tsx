import Link from "next/link";
import type { ReactNode } from "react";
import { ChartIcon, LinkIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { analyticsCardClass } from "./ChartCard";

/** Placeholder tiles and charts in the page's shape while the first answer loads. */
export function AnalyticsSkeleton() {
  return (
    <div role="status" aria-label="Loading analytics" className="space-y-5">
      <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        {[0, 1, 2, 3].map((tile) => (
          <div key={tile} className={`${analyticsCardClass} space-y-3 motion-safe:animate-pulse`}>
            <div className="h-3.5 w-24 rounded-full bg-lavender" />
            <div className="h-9 w-20 rounded-lg bg-lavender-soft" />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className={`${analyticsCardClass} motion-safe:animate-pulse`}>
        <div className="h-4 w-36 rounded-full bg-lavender" />
        <div className="mt-6 flex h-48 items-end gap-2">
          {[40, 65, 30, 80, 55, 90, 45, 70, 35, 60, 85, 50].map((height, index) => (
            <div key={index} className="flex-1 rounded-t-[4px] bg-lavender-soft" style={{ height: `${height}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

function StateCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className={`${analyticsCardClass} px-6 py-12 text-center`}>
      <span
        aria-hidden="true"
        className="mx-auto grid size-14 place-items-center rounded-2xl border-2 border-line bg-accent text-accent-contrast shadow-hard-sm"
      >
        {icon}
      </span>
      <h3 className="mt-5 font-display text-xl font-bold">{title}</h3>
      {children}
    </div>
  );
}

const stateTextClass = "mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted";

/** The period has no clicks: say why that can happen and offer the longest period. */
export function NoClicks({ shortUrl, onShowAll }: { shortUrl: string | null; onShowAll: (() => void) | null }) {
  return (
    <StateCard icon={<ChartIcon width={24} height={24} strokeWidth={2.5} />} title="No clicks in this period">
      <p className={stateTextClass}>
        {shortUrl ? `Share ${shortUrl} and its clicks will show up here.` : "Share your short links and their clicks will show up here."}{" "}
        Visits from bots and link previews aren&apos;t counted.
      </p>
      {onShowAll ? (
        <button type="button" onClick={onShowAll} className={`${buttonClass("secondary", "sm")} mt-6`}>
          Show the last 2 years
        </button>
      ) : null}
    </StateCard>
  );
}

/** Loading failed for a reason other than the session or a missing link. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={`${analyticsCardClass} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
      <p role="alert" className="text-sm">
        {message}
      </p>
      <button type="button" onClick={onRetry} className={buttonClass("secondary", "sm")}>
        Try again
      </button>
    </div>
  );
}

/** The link in the address isn't the user's, was deleted, or never existed. */
export function LinkNotFound() {
  return (
    <StateCard icon={<LinkIcon width={24} height={24} strokeWidth={2.5} />} title="This link isn't available">
      <p className={stateTextClass}>
        It may have been deleted, or it belongs to another account. Your other links still have their numbers.
      </p>
      <Link href="/dashboard/analytics" className={`${buttonClass("primary", "sm")} mt-6`}>
        See all your analytics
      </Link>
    </StateCard>
  );
}
