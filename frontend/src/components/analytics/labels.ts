import type { BreakdownItem, CityItem } from "@/lib/analytics";

/** Which column a breakdown groups by; decides how its raw values read. */
export type BreakdownKind = "referrer" | "country" | "city" | "language" | "device" | "os" | "browser";

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

const DEVICE_LABELS: Record<string, string> = {
  mobile: "Phone",
  tablet: "Tablet",
  desktop: "Computer",
  other: "Other device",
};

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Intl.DisplayNames throws on malformed codes; fall back to the code itself. */
function displayName(names: Intl.DisplayNames, code: string): string {
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

/** "DE" -> "Germany". */
export function countryName(code: string): string {
  return displayName(regionNames, code.toUpperCase());
}

/** How one breakdown value reads; a missing value is a direct visit (referrers) or "Unknown". */
export function breakdownLabel(kind: BreakdownKind, item: BreakdownItem | CityItem): string {
  const { value } = item;
  if (value === null) return kind === "referrer" ? "Direct" : "Unknown";
  switch (kind) {
    case "country":
      return countryName(value);
    case "language":
      return displayName(languageNames, value);
    case "device":
      return DEVICE_LABELS[value] ?? value;
    case "city": {
      const country = "country_code" in item ? item.country_code : null;
      return country ? `${value}, ${country.toUpperCase()}` : value;
    }
    default:
      return value;
  }
}

/** "14:00–15:00" for the hour starting at 14. */
export function hourRange(hour: number): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(hour)}:00–${pad((hour + 1) % 24)}:00`;
}

/** Share of a total as a whole percentage, "<1%" for small but non-zero shares. */
export function formatShare(part: number, total: number): string {
  if (total === 0) return "0%";
  const share = (part / total) * 100;
  return share > 0 && share < 1 ? "<1%" : `${Math.round(share)}%`;
}
