"use client";

import { formatClicks } from "@/components/dashboard/linkDisplay";
import type { Analytics, AnalyticsInterval } from "@/lib/analytics";
import { formatPeriod } from "@/lib/analyticsRange";
import { ChartCard, DataTable } from "./ChartCard";
import { niceTicks } from "./chartScale";
import { useChartCursor } from "./useChartCursor";

function formatTick(value: number): string {
  return value >= 10_000 ? `${Math.round(value / 1000)}K` : value.toLocaleString("en-US");
}

const INTERVAL_NAMES: Record<AnalyticsInterval, string> = { day: "Daily", week: "Weekly", month: "Monthly" };

type ClicksChartProps = {
  timeline: Analytics["timeline"];
  interval: AnalyticsInterval;
};

/**
 * Clicks over time as columns: one series, so one color and no legend. Hover or arrow keys show a
 * period's count; "Show table" lists every period.
 */
export function ClicksChart({ timeline, interval }: ClicksChartProps) {
  const { active, setActive, focusProps } = useChartCursor(timeline.length);
  const ticks = niceTicks(Math.max(0, ...timeline.map((point) => point.clicks)));
  const top = ticks[ticks.length - 1];
  const count = timeline.length;
  // With many thin columns a gap would eat the bars; the 2px surface gap only where they're wide.
  const gap = count <= 60 ? "2px" : "0px";
  const activePoint = active === null ? null : timeline[active];
  // X axis: first, middle and last period (every period when there are only one or two).
  const axisLabels =
    count > 2 ? [timeline[0], timeline[Math.floor((count - 1) / 2)], timeline[count - 1]] : timeline;

  const table = (
    <DataTable
      caption={`${INTERVAL_NAMES[interval]} clicks`}
      head={
        <tr>
          <th scope="col" className="px-3 py-2 font-semibold">
            Period
          </th>
          <th scope="col" className="px-3 py-2 text-right font-semibold">
            Clicks
          </th>
        </tr>
      }
    >
      {timeline.map((point) => (
        <tr key={point.period}>
          <td className="px-3 py-2">{formatPeriod(point.period, interval)}</td>
          <td className="px-3 py-2 text-right font-mono tabular-nums">{point.clicks.toLocaleString("en-US")}</td>
        </tr>
      ))}
    </DataTable>
  );

  return (
    <ChartCard
      title="Clicks over time"
      description={`${INTERVAL_NAMES[interval]} totals. Point at a column, or focus the chart and use the arrow keys.`}
      table={table}
    >
      <div className="flex gap-2">
        {/* Y axis: tick labels in a narrow column beside the plot. */}
        <div aria-hidden="true" className="relative h-56 w-9 shrink-0 font-mono text-[11px] text-muted tabular-nums">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 leading-none"
              style={{ bottom: `${(tick / top) * 100}%` }}
            >
              {formatTick(tick)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div
            role="group"
            aria-label={`Clicks over time, ${count} ${interval === "day" ? "days" : `${interval}s`}`}
            {...focusProps}
            className="relative h-56 rounded-sm outline-offset-4"
          >
            {ticks.map((tick) => (
              <span
                key={tick}
                aria-hidden="true"
                className="absolute inset-x-0 border-t border-line-soft"
                style={{ bottom: `${(tick / top) * 100}%` }}
              />
            ))}
            <div
              className="absolute inset-0 grid items-end"
              style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`, columnGap: gap }}
            >
              {timeline.map((point, index) => (
                <div
                  key={point.period}
                  aria-hidden="true"
                  onPointerEnter={() => setActive(index)}
                  className="flex h-full items-end justify-center"
                >
                  <div
                    className={`w-full max-w-6 rounded-t-[4px] transition-colors ${
                      index === active ? "bg-foreground" : "bg-foreground/55"
                    }`}
                    style={{ height: point.clicks > 0 ? `max(2px, ${(point.clicks / top) * 100}%)` : 0 }}
                  />
                </div>
              ))}
            </div>

            {activePoint && active !== null ? (
              <div
                className="pointer-events-none absolute -top-2 z-10 rounded-lg border-2 border-line bg-surface px-2.5 py-1.5 text-xs shadow-hard-sm"
                style={{
                  left: `${((active + 0.5) / count) * 100}%`,
                  transform: `translate(${active < count * 0.2 ? "0" : active > count * 0.8 ? "-100%" : "-50%"}, -100%)`,
                }}
              >
                <span className="block font-display text-sm font-bold whitespace-nowrap">
                  {formatClicks(activePoint.clicks)}
                </span>
                <span className="block whitespace-nowrap text-muted">{formatPeriod(activePoint.period, interval)}</span>
              </div>
            ) : null}
          </div>

          <div aria-hidden="true" className="mt-2 flex justify-between gap-2 text-[11px] text-muted">
            {axisLabels.map((point) => (
              <span key={point.period} className="truncate">
                {formatPeriod(point.period, interval)}
              </span>
            ))}
          </div>
        </div>
      </div>

      <p role="status" className="sr-only">
        {activePoint ? `${formatPeriod(activePoint.period, interval)}: ${formatClicks(activePoint.clicks)}` : ""}
      </p>
    </ChartCard>
  );
}
