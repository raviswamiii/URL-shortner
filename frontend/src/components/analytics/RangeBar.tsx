"use client";

import { useId } from "react";
import type { AnalyticsInterval } from "@/lib/analytics";
import {
  addDays,
  HISTORY_DAYS,
  presetRange,
  RANGE_PRESETS,
  rangeError,
  type RangeValue,
} from "@/lib/analyticsRange";

const INTERVALS: { id: AnalyticsInterval; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
];

const segmentGroupClass = "inline-flex flex-wrap gap-1 rounded-xl border-2 border-line bg-surface p-1";

function segmentClass(selected: boolean): string {
  return `rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
    selected ? "bg-accent text-accent-contrast" : "text-muted hover:bg-lavender-soft hover:text-foreground"
  }`;
}

const dateInputClass =
  "mt-1 block rounded-xl border-2 border-line bg-surface px-3 py-1.5 text-sm text-foreground transition-shadow focus:shadow-hard-sm aria-invalid:bg-pink/20";

type RangeBarProps = {
  value: RangeValue;
  today: string;
  onChange: (value: RangeValue) => void;
};

/** The one filter row above the analytics: period presets, custom dates and the chart grouping. */
export function RangeBar({ value, today, onChange }: RangeBarProps) {
  const errorId = useId();
  const error = rangeError(value, today);
  const earliest = addDays(today, -HISTORY_DAYS);

  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <div role="group" aria-label="Period" className={segmentGroupClass}>
          {RANGE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={value.preset === preset.id}
              onClick={() => onChange(presetRange(preset.id, today))}
              className={segmentClass(value.preset === preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-end gap-2">
          <label className="text-xs font-semibold text-muted">
            From
            <input
              type="date"
              value={value.start}
              min={earliest}
              max={today}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => onChange({ ...value, preset: "custom", start: event.target.value })}
              className={dateInputClass}
            />
          </label>
          <label className="text-xs font-semibold text-muted">
            To
            <input
              type="date"
              value={value.end}
              min={earliest}
              max={today}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => onChange({ ...value, preset: "custom", end: event.target.value })}
              className={dateInputClass}
            />
          </label>
        </div>

        <div role="group" aria-label="Group clicks by" className={segmentGroupClass}>
          {INTERVALS.map((interval) => (
            <button
              key={interval.id}
              type="button"
              aria-pressed={value.interval === interval.id}
              onClick={() => onChange({ ...value, interval: interval.id })}
              className={segmentClass(value.interval === interval.id)}
            >
              {interval.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p id={errorId} role="alert" className="mt-3 text-sm font-medium">
          {error}
        </p>
      ) : null}
    </div>
  );
}
