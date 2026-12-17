"use client";

import { formatClicks } from "@/components/dashboard/linkDisplay";
import { ChartCard, DataTable } from "./ChartCard";
import { hourRange, WEEKDAYS } from "./labels";
import { useChartCursor } from "./useChartCursor";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/**
 * Sequential scale: one hue (the text color) from faint to strong, so it reads in both themes.
 * Index 0 is "no clicks"; 1-5 split the busiest cell's count into fifths.
 */
const LEVEL_CLASSES = [
  "bg-lavender-soft",
  "bg-foreground/15",
  "bg-foreground/30",
  "bg-foreground/50",
  "bg-foreground/70",
  "bg-foreground/90",
];

function level(count: number, max: number): number {
  return count === 0 ? 0 : Math.max(1, Math.ceil((count / max) * 5));
}

type ActivityHeatmapProps = {
  /** 7 rows (Monday first) of 24 hourly counts. */
  grid: number[][];
  timeZone: string;
};

/** Popular days and times: a 7 x 24 grid of hourly click counts in the viewer's time zone. */
export function ActivityHeatmap({ grid, timeZone }: ActivityHeatmapProps) {
  const cells = grid.flat();
  const max = Math.max(1, ...cells);
  const { active, setActive, focusProps } = useChartCursor(cells.length, HOURS.length);
  const busiest = cells.indexOf(Math.max(...cells));
  const shown = active ?? busiest;
  const shownDay = Math.floor(shown / 24);
  const shownHour = shown % 24;
  const readout = `${WEEKDAYS[shownDay]}, ${hourRange(shownHour)}: ${formatClicks(cells[shown])}`;

  const table = (
    <DataTable
      caption={`Clicks by weekday and hour, ${timeZone}`}
      head={
        <tr>
          <th scope="col" className="px-3 py-2 font-semibold">
            Hour
          </th>
          {WEEKDAYS.map((day) => (
            <th key={day} scope="col" className="px-3 py-2 text-right font-semibold">
              {day.slice(0, 3)}
            </th>
          ))}
        </tr>
      }
    >
      {HOURS.map((hour) => (
        <tr key={hour}>
          <th scope="row" className="px-3 py-1.5 font-mono font-normal whitespace-nowrap">
            {hourRange(hour)}
          </th>
          {grid.map((row, day) => (
            <td key={WEEKDAYS[day]} className="px-3 py-1.5 text-right font-mono tabular-nums">
              {row[hour]}
            </td>
          ))}
        </tr>
      ))}
    </DataTable>
  );

  return (
    <ChartCard
      title="Popular days and times"
      description={`Clicks per hour of the week, in your time zone (${timeZone}).`}
      table={table}
    >
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[30rem]">
          <div
            role="group"
            aria-label="Clicks by weekday and hour. Use the arrow keys to move between hours and days."
            {...focusProps}
            className="grid grid-cols-[2.5rem_repeat(24,minmax(0,1fr))] gap-[2px] rounded-sm outline-offset-4"
          >
            <span aria-hidden="true" />
            {HOURS.map((hour) => (
              <span key={hour} aria-hidden="true" className="text-center font-mono text-[10px] text-muted">
                {hour % 3 === 0 ? String(hour).padStart(2, "0") : ""}
              </span>
            ))}
            {grid.map((row, day) => (
              <div key={WEEKDAYS[day]} className="contents">
                <span aria-hidden="true" className="self-center text-xs text-muted">
                  {WEEKDAYS[day].slice(0, 3)}
                </span>
                {row.map((count, hour) => {
                  const index = day * 24 + hour;
                  return (
                    <span
                      key={hour}
                      aria-hidden="true"
                      onPointerEnter={() => setActive(index)}
                      className={`h-6 rounded-[3px] ${LEVEL_CLASSES[level(count, max)]} ${
                        index === active ? "outline-2 outline-offset-1 outline-line" : ""
                      }`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <p role="status" className="font-medium">
          {active === null ? <span className="text-muted">Busiest: </span> : null}
          {readout}
        </p>
        <div aria-hidden="true" className="flex items-center gap-1.5 text-muted">
          Fewer
          {LEVEL_CLASSES.map((className) => (
            <span key={className} className={`size-3 rounded-[3px] ${className}`} />
          ))}
          More
        </div>
      </div>
    </ChartCard>
  );
}
