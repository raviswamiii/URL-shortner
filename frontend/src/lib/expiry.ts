import type { LinkStatus } from "./links";

/** Matches StatusPill's tones: lime for good, lavender for neutral, pink for needs attention. */
type StatusTone = "positive" | "neutral" | "attention";

/** The quick-pick expiration offered next to "Never" and "Custom", per the product spec. */
export const PRESET_EXPIRY_DAYS = 90;
export const MAX_EXPIRY_DAYS = 3650;

/**
 * How a link's expiration is chosen in a form.
 * "keep" leaves `expires_at` out of the request: a new link gets the account's default
 * expiration, and an edited link keeps its current one.
 */
export type ExpiryMode = "keep" | "never" | "preset" | "custom";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local calendar date as yyyy-mm-dd, the value format of `DateField`. */
export function toDateInputValue(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** A custom date means "working until the end of that day" in the user's time zone. */
function endOfLocalDay(dateValue: string): Date {
  const [year, month, day] = dateValue.split("-").map(Number);
  return new Date(year, month - 1, day, 23, 59, 59);
}

/**
 * The `expires_at` value to send for a form choice: undefined = leave it out ("keep"),
 * null = never, otherwise an ISO date-time.
 */
export function expiryPayload(mode: ExpiryMode, customDate: string): string | null | undefined {
  if (mode === "keep") return undefined;
  if (mode === "never") return null;
  if (mode === "preset") return new Date(Date.now() + PRESET_EXPIRY_DAYS * DAY_MS).toISOString();
  return endOfLocalDay(customDate).toISOString();
}

/** Problem with a custom date, or null when it is usable. */
export function customDateError(mode: ExpiryMode, customDate: string): string | null {
  if (mode !== "custom") return null;
  if (!customDate) return "Pick the date the link should stop working.";
  if (endOfLocalDay(customDate).getTime() <= Date.now()) return "Pick today or a later date.";
  return null;
}

function startOfLocalDay(time: number): number {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/** Short status label and color for a link card. */
export function describeLinkStatus(
  status: LinkStatus,
  expiresAt: string | null,
  now: number = Date.now(),
): { label: string; tone: StatusTone } {
  if (status === "disabled") return { label: "Disabled by moderator", tone: "attention" };
  if (status === "expired") return { label: "Expired", tone: "attention" };
  if (!expiresAt) return { label: "Active", tone: "positive" };

  const expiresTime = new Date(expiresAt).getTime();
  if (expiresTime - now <= DAY_MS) return { label: "Expires within 24 hours", tone: "attention" };
  // Calendar days, so a link set to stop "10 days from today" reads "in 10 days" whatever the hour.
  // Rounding absorbs the 23- or 25-hour days around daylight-saving changes.
  const daysLeft = Math.round((startOfLocalDay(expiresTime) - startOfLocalDay(now)) / DAY_MS);
  if (daysLeft <= 1) return { label: "Expires tomorrow", tone: "attention" };
  if (daysLeft <= 30) return { label: `Expires in ${daysLeft} days`, tone: "neutral" };
  return { label: `Expires ${formatDate(expiresAt)}`, tone: "neutral" };
}

/** Plain-language summary of the account default, e.g. "after 90 days". */
export function describeDefaultExpiry(days: number | null): string {
  if (days === null) return "never";
  return days === 1 ? "after 1 day" : `after ${days} days`;
}
