"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { splitUrl } from "@/components/dashboard/linkDisplay";
import { ArrowRightIcon, ExternalLinkIcon } from "@/components/ui/icons";
import { ApiError, isSessionExpired } from "@/lib/api";
import { getAnalytics, type Analytics } from "@/lib/analytics";
import {
  browserTimeZone,
  presetRange,
  rangeError,
  todayIn,
  type RangeValue,
} from "@/lib/analyticsRange";
import { getLink, type ShortenedLink } from "@/lib/links";
import { ActivityHeatmap } from "./ActivityHeatmap";
import { AnalyticsSkeleton, LinkNotFound, LoadError, NoClicks } from "./AnalyticsStates";
import { BreakdownList } from "./BreakdownList";
import { ClicksChart } from "./ClicksChart";
import { RangeBar } from "./RangeBar";
import { SummaryTiles } from "./SummaryTiles";
import { TopLinksTable } from "./TopLinksTable";

const UNKNOWN_TIME_ZONE = "Unknown time zone.";

type AnalyticsResult = { key: string; data: Analytics | null; error: string | null; notFound: boolean };
type LinkResult = { id: number; link: ShortenedLink | null; notFound: boolean };

/** `?link=123` -> 123; anything else that isn't a positive whole number is no valid link. */
function parseLinkId(value: string | null): number | null {
  return value !== null && /^[1-9]\d{0,15}$/.test(value) ? Number(value) : null;
}

/**
 * The analytics page: all the user's links, or one link with `?link=<id>`. One filter row scopes
 * every number below it; a new range keeps the previous numbers on screen, dimmed, until the
 * answer arrives.
 */
export function AnalyticsView() {
  const searchParams = useSearchParams();
  const linkParam = searchParams.get("link");
  const linkId = parseLinkId(linkParam);
  const badLinkParam = linkParam !== null && linkId === null;
  const { reloadKey, handleSessionExpired } = useDashboard();

  const [timeZone, setTimeZone] = useState(browserTimeZone);
  const today = todayIn(timeZone);
  const [range, setRange] = useState<RangeValue>(() => presetRange("30d", todayIn(browserTimeZone())));
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<AnalyticsResult | null>(null);
  const [linkResult, setLinkResult] = useState<LinkResult | null>(null);

  const invalidRange = rangeError(range, today) !== null;
  const requestKey = [linkId, range.start, range.end, range.interval, timeZone, reloadKey, retry].join("|");

  useEffect(() => {
    if (invalidRange || badLinkParam) return;
    let active = true;
    getAnalytics(linkId, { start: range.start, end: range.end, tz: timeZone, interval: range.interval })
      .then((data) => {
        if (active) setResult({ key: requestKey, data, error: null, notFound: false });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isSessionExpired(error)) {
          handleSessionExpired();
          return;
        }
        if (error instanceof ApiError && error.status === 404) {
          setResult({ key: requestKey, data: null, error: null, notFound: true });
          return;
        }
        // The database doesn't know the browser's zone name: fall back to UTC, keeping the preset.
        if (error instanceof ApiError && error.message === UNKNOWN_TIME_ZONE && timeZone !== "UTC") {
          setTimeZone("UTC");
          setRange((current) => (current.preset === "custom" ? current : presetRange(current.preset, todayIn("UTC"))));
          return;
        }
        const message = error instanceof Error ? error.message : "Couldn't load your analytics right now.";
        setResult({ key: requestKey, data: null, error: message, notFound: false });
      });
    return () => {
      active = false;
    };
  }, [
    requestKey,
    invalidRange,
    badLinkParam,
    linkId,
    range.start,
    range.end,
    range.interval,
    timeZone,
    handleSessionExpired,
  ]);

  // The link's own details for the page header (alias, destination).
  useEffect(() => {
    if (linkId === null) return;
    let active = true;
    getLink(linkId)
      .then((link) => {
        if (active) setLinkResult({ id: linkId, link, notFound: false });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isSessionExpired(error)) {
          handleSessionExpired();
          return;
        }
        const notFound = error instanceof ApiError && error.status === 404;
        setLinkResult({ id: linkId, link: null, notFound });
      });
    return () => {
      active = false;
    };
  }, [linkId, reloadKey, handleSessionExpired]);

  const link = linkResult?.id === linkId ? linkResult.link : null;
  const isLoading = result?.key !== requestKey;
  const notFound =
    badLinkParam ||
    (result?.notFound === true && !isLoading) ||
    (linkId !== null && linkResult?.id === linkId && linkResult.notFound);
  const data = result?.data ?? null;
  const loadError = !isLoading ? (result?.error ?? null) : null;

  return (
    <div className="space-y-6">
      <AnalyticsHeader linkId={linkId} link={link} timeZone={timeZone} />

      {notFound ? (
        <LinkNotFound />
      ) : (
        <>
          <RangeBar value={range} today={today} onChange={setRange} />
          {invalidRange ? null : loadError ? (
            <LoadError message={loadError} onRetry={() => setRetry((count) => count + 1)} />
          ) : !data ? (
            <AnalyticsSkeleton />
          ) : (
            <div
              aria-busy={isLoading}
              className={`space-y-5 transition-opacity duration-200 ${isLoading ? "opacity-60" : ""}`}
            >
              <SummaryTiles analytics={data} />
              {data.total_clicks === 0 ? (
                <NoClicks
                  shortUrl={link?.short_url ?? null}
                  onShowAll={range.preset === "2y" ? null : () => setRange(presetRange("2y", today))}
                />
              ) : (
                <AnalyticsCharts analytics={data} />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function AnalyticsHeader({
  linkId,
  link,
  timeZone,
}: {
  linkId: number | null;
  link: ShortenedLink | null;
  timeZone: string;
}) {
  if (linkId === null) {
    return (
      <div>
        <h2 className="font-display text-2xl font-bold">All your links</h2>
        <p className="mt-1 text-sm text-muted">
          Clicks on every link you haven&apos;t deleted, bots excluded. Days and hours follow your time zone,{" "}
          {timeZone}.
        </p>
      </div>
    );
  }

  const destination = link ? splitUrl(link.url) : null;
  return (
    <div className="space-y-3">
      <Link
        href="/dashboard/analytics"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-foreground"
      >
        <ArrowRightIcon width={14} height={14} className="rotate-180" />
        All links
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-bold break-all">
            {link ? <span className="font-mono">{link.short_code}</span> : "Link analytics"}
          </h2>
          {destination && link ? (
            <p className="mt-1 truncate text-sm text-muted" title={link.url}>
              Goes to <span className="font-semibold text-foreground">{destination.host}</span>
              {destination.rest}
            </p>
          ) : null}
        </div>
        {link ? (
          <a
            href={link.short_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-foreground"
          >
            Open short link
            <ExternalLinkIcon width={14} height={14} />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : null}
      </div>
    </div>
  );
}

const LOCATION_NOTE = "Approximate, worked out from the visitor's IP address.";

/** Every chart for a period that has clicks. */
function AnalyticsCharts({ analytics }: { analytics: Analytics }) {
  const total = analytics.total_clicks;
  return (
    <>
      <ClicksChart timeline={analytics.timeline} interval={analytics.range.interval} />

      <div className="grid gap-5 lg:grid-cols-2">
        <BreakdownList
          title="Referrers"
          description="The site a click came from. Direct: no site, such as apps, email or a typed link."
          kind="referrer"
          breakdown={analytics.referrers}
          total={total}
        />
        <BreakdownList
          title="Countries"
          description={LOCATION_NOTE}
          kind="country"
          breakdown={analytics.countries}
          total={total}
        />
        <BreakdownList title="Cities" description={LOCATION_NOTE} kind="city" breakdown={analytics.cities} total={total} />
        <BreakdownList
          title="Languages"
          description="The first language set on the visitor's device."
          kind="language"
          breakdown={analytics.languages}
          total={total}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <BreakdownList title="Devices" kind="device" breakdown={analytics.devices} total={total} />
        <BreakdownList title="Operating systems" kind="os" breakdown={analytics.operating_systems} total={total} />
        <BreakdownList title="Browsers" kind="browser" breakdown={analytics.browsers} total={total} />
      </div>

      <ActivityHeatmap grid={analytics.by_weekday_hour} timeZone={analytics.range.tz} />

      {analytics.top_links ? <TopLinksTable links={analytics.top_links} total={total} /> : null}
    </>
  );
}
