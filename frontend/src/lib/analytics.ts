import { apiRequest } from "./api";

/** How the clicks-over-time chart groups clicks. */
export type AnalyticsInterval = "day" | "week" | "month";

export interface BreakdownItem {
  /** null when unknown; for referrers, null is a direct visit. */
  value: string | null;
  clicks: number;
}

export interface CityItem extends BreakdownItem {
  country_code: string | null;
}

export interface Breakdown<Item extends BreakdownItem = BreakdownItem> {
  /** Most-clicked first, at most 10. */
  items: Item[];
  /** Clicks on every value not in `items`. */
  other: number;
}

export interface TopLink {
  id: number;
  short_code: string;
  short_url: string;
  url: string;
  clicks: number;
}

export interface Analytics {
  range: { start: string; end: string; tz: string; interval: AnalyticsInterval };
  total_clicks: number;
  /** One point per day, week (from Monday) or month, including periods without clicks. */
  timeline: { period: string; clicks: number }[];
  referrers: Breakdown;
  countries: Breakdown;
  cities: Breakdown<CityItem>;
  languages: Breakdown;
  devices: Breakdown;
  operating_systems: Breakdown;
  browsers: Breakdown;
  /** 7 rows (Monday first) of 24 hourly counts, in the requested time zone. */
  by_weekday_hour: number[][];
  /** Most-clicked links; only in the all-links answer. */
  top_links: TopLink[] | null;
}

export interface AnalyticsQuery {
  /** YYYY-MM-DD, inclusive. */
  start: string;
  end: string;
  tz: string;
  interval: AnalyticsInterval;
}

/** Click analytics for one owned link, or for all the user's links when `linkId` is null. */
export async function getAnalytics(linkId: number | null, query: AnalyticsQuery): Promise<Analytics> {
  const params = new URLSearchParams({ ...query });
  const path = linkId === null ? "/api/v1/analytics" : `/api/v1/links/${linkId}/analytics`;
  return apiRequest<Analytics>(`${path}?${params.toString()}`, {
    fallbackError: "Couldn't load your analytics right now.",
  });
}
