import type { Analytics } from "@/lib/analytics";
import { daysBetween } from "@/lib/analyticsRange";
import { formatClicks } from "@/components/dashboard/linkDisplay";
import { breakdownLabel } from "./labels";

type Tile = { label: string; value: string; hint: string };

function averagePerDay(analytics: Analytics): string {
  const average = analytics.total_clicks / daysBetween(analytics.range.start, analytics.range.end);
  return average.toLocaleString("en-US", { maximumFractionDigits: average < 10 ? 1 : 0 });
}

/** The four headline numbers for the selected period. */
export function SummaryTiles({ analytics }: { analytics: Analytics }) {
  const topReferrer = analytics.referrers.items[0];
  const topCountry = analytics.countries.items[0];
  const days = daysBetween(analytics.range.start, analytics.range.end);

  const tiles: Tile[] = [
    {
      label: "Total clicks",
      value: analytics.total_clicks.toLocaleString("en-US"),
      hint: `Over ${days.toLocaleString("en-US")} ${days === 1 ? "day" : "days"}, bots excluded`,
    },
    { label: "Average per day", value: averagePerDay(analytics), hint: "Clicks a day in this period" },
    {
      label: "Top referrer",
      value: topReferrer ? breakdownLabel("referrer", topReferrer) : "–",
      hint: topReferrer ? formatClicks(topReferrer.clicks) : "No clicks yet",
    },
    {
      label: "Top country",
      value: topCountry ? breakdownLabel("country", topCountry) : "–",
      hint: topCountry ? formatClicks(topCountry.clicks) : "No clicks yet",
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
      {tiles.map((tile, index) => (
        <div
          key={tile.label}
          className="flex min-w-0 flex-col rounded-2xl border-2 border-line bg-surface p-4 shadow-hard sm:p-5"
        >
          <dt className="text-sm font-semibold">{tile.label}</dt>
          <dd
            className={`mt-2 truncate font-display leading-tight font-bold tracking-tight ${
              index < 2 ? "text-4xl sm:text-[2.75rem]" : "text-2xl sm:text-3xl"
            }`}
            title={tile.value}
          >
            {tile.value}
          </dd>
          <dd className="mt-3 text-xs text-muted">{tile.hint}</dd>
        </div>
      ))}
    </dl>
  );
}
