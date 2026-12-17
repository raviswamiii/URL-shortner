/**
 * Dates and ranges for the analytics page. No imports that run code, so `node --test` can load
 * this file directly (see tests/analytics.test.ts).
 */
import type { AnalyticsInterval } from "./analytics";

/** History the API keeps for every account until plans exist: today and the 730 days before. */
export const HISTORY_DAYS = 730;

export type RangePreset = "7d" | "30d" | "90d" | "12m" | "2y" | "custom";

export type RangeValue = {
  preset: RangePreset;
  /** YYYY-MM-DD, inclusive; "" while a date field is cleared. */
  start: string;
  end: string;
  interval: AnalyticsInterval;
};

type FixedPreset = Exclude<RangePreset, "custom">;

/** Presets end today; each picks the grouping that keeps the chart readable. */
export const RANGE_PRESETS: { id: FixedPreset; label: string; days: number; interval: AnalyticsInterval }[] = [
  { id: "7d", label: "7 days", days: 7, interval: "day" },
  { id: "30d", label: "30 days", days: 30, interval: "day" },
  { id: "90d", label: "90 days", days: 90, interval: "day" },
  { id: "12m", label: "12 months", days: 365, interval: "week" },
  { id: "2y", label: "2 years", days: HISTORY_DAYS + 1, interval: "month" },
];

/** The browser's IANA time zone, so days and hours match the viewer's clock. */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** Today's date (YYYY-MM-DD) in `timeZone`; `now` is for tests. en-CA formats dates as YYYY-MM-DD. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Adds whole days to a YYYY-MM-DD date. Done in UTC, where every day has 24 hours. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Calendar days from `start` to `end`, both included. */
export function daysBetween(start: string, end: string): number {
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
}

export function presetRange(preset: FixedPreset, today: string): RangeValue {
  const { days, interval } = RANGE_PRESETS.find((item) => item.id === preset) ?? RANGE_PRESETS[1];
  return { preset, start: addDays(today, -(days - 1)), end: today, interval };
}

/** Why the chosen dates can't be shown, or null when they can. Mirrors the API's checks. */
export function rangeError(value: RangeValue, today: string): string | null {
  if (!value.start || !value.end) return "Choose both a start and an end date.";
  if (value.end > today) return "The end date can't be in the future.";
  if (value.start > value.end) return "The start date must be on or before the end date.";
  if (value.start < addDays(today, -HISTORY_DAYS)) return "Analytics go back at most 2 years.";
  return null;
}

/** "17 Dec 2026"; the date is a calendar day, so it's formatted in UTC to stay that day. */
export function formatDay(day: string, options: Intl.DateTimeFormatOptions = {}): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    ...options,
  });
}

/** How a timeline period reads: "17 Dec 2026", "Week of 14 Dec 2026" or "December 2026". */
export function formatPeriod(period: string, interval: AnalyticsInterval): string {
  if (interval === "month") return formatDay(period, { day: undefined, month: "long" });
  if (interval === "week") return `Week of ${formatDay(period)}`;
  return formatDay(period);
}
