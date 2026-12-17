import type { Breakdown, BreakdownItem } from "@/lib/analytics";
import { ChartCard } from "./ChartCard";
import { breakdownLabel, formatShare, type BreakdownKind } from "./labels";

type Row = { key: string; label: string; clicks: number; isOther: boolean };

type BreakdownListProps<Item extends BreakdownItem> = {
  title: string;
  description?: string;
  kind: BreakdownKind;
  breakdown: Breakdown<Item>;
  total: number;
};

/**
 * One ranked breakdown (referrers, countries, browsers ...) as labelled horizontal bars, most
 * clicks first, with everything past the top 10 folded into "Other". Labels and counts are text,
 * so the list needs no separate table view; the share is in the hover title and for screen readers.
 */
export function BreakdownList<Item extends BreakdownItem>({
  title,
  description,
  kind,
  breakdown,
  total,
}: BreakdownListProps<Item>) {
  const rows: Row[] = breakdown.items.map((item, index) => ({
    key: `${index}-${item.value ?? ""}`,
    label: breakdownLabel(kind, item),
    clicks: item.clicks,
    isOther: false,
  }));
  if (breakdown.other > 0) rows.push({ key: "other", label: "Other", clicks: breakdown.other, isOther: true });
  const largest = Math.max(1, ...rows.map((row) => row.clicks));

  return (
    <ChartCard title={title} description={description}>
      <ol className="space-y-2.5">
        {rows.map((row) => {
          const share = formatShare(row.clicks, total);
          return (
            <li
              key={row.key}
              title={`${row.label}: ${row.clicks.toLocaleString("en-US")} (${share} of clicks)`}
              className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 text-sm"
            >
              <span className={`truncate ${row.isOther ? "text-muted" : "font-medium"}`}>{row.label}</span>
              <span aria-hidden="true" className="h-2.5 rounded-r-[4px] bg-lavender-soft">
                <span
                  className={`block h-full rounded-r-[4px] ${row.isOther ? "bg-foreground/25" : "bg-foreground/60"}`}
                  style={{ width: `${Math.max(2, (row.clicks / largest) * 100)}%` }}
                />
              </span>
              <span className="text-right font-mono text-xs whitespace-nowrap tabular-nums">
                {row.clicks.toLocaleString("en-US")}
                <span className="sr-only"> clicks, {share}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </ChartCard>
  );
}
