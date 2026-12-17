/**
 * Unit tests for the analytics page's pure logic: date ranges, presets, axis ticks and labels.
 * Run with `npm test` (Node's built-in test runner, which strips the TypeScript types itself).
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { niceTicks } from "../src/components/analytics/chartScale.ts";
import { breakdownLabel, formatShare, hourRange } from "../src/components/analytics/labels.ts";
import {
  addDays,
  daysBetween,
  formatPeriod,
  HISTORY_DAYS,
  presetRange,
  rangeError,
  todayIn,
} from "../src/lib/analyticsRange.ts";

describe("dates", () => {
  test("addDays crosses months, leap days and years", () => {
    assert.equal(addDays("2028-02-28", 1), "2028-02-29");
    assert.equal(addDays("2026-02-28", 1), "2026-03-01");
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  });

  test("addDays is not shifted by daylight-saving changes", () => {
    assert.equal(addDays("2026-03-07", 2), "2026-03-09");
    assert.equal(addDays("2025-11-01", 2), "2025-11-03");
  });

  test("daysBetween counts both ends", () => {
    assert.equal(daysBetween("2026-12-17", "2026-12-17"), 1);
    assert.equal(daysBetween("2026-03-01", "2026-03-31"), 31);
    assert.equal(daysBetween(addDays("2026-12-17", -HISTORY_DAYS), "2026-12-17"), 731);
  });

  test("todayIn reads the calendar day in the given time zone", () => {
    const moment = new Date("2026-03-10T23:30:00Z");
    assert.equal(todayIn("UTC", moment), "2026-03-10");
    assert.equal(todayIn("Asia/Kolkata", moment), "2026-03-11");
    assert.equal(todayIn("America/Los_Angeles", moment), "2026-03-10");
  });

  test("formatPeriod names days, weeks and months", () => {
    assert.equal(formatPeriod("2026-12-17", "day"), "17 Dec 2026");
    assert.equal(formatPeriod("2026-12-14", "week"), "Week of 14 Dec 2026");
    assert.equal(formatPeriod("2026-12-01", "month"), "December 2026");
  });
});

describe("ranges", () => {
  const today = "2026-12-17";

  test("presets end today and pick a readable grouping", () => {
    assert.deepEqual(presetRange("7d", today), { preset: "7d", start: "2026-12-11", end: today, interval: "day" });
    assert.deepEqual(presetRange("30d", today), { preset: "30d", start: "2026-11-18", end: today, interval: "day" });
    assert.equal(presetRange("12m", today).interval, "week");
    assert.deepEqual(presetRange("2y", today), {
      preset: "2y",
      start: addDays(today, -HISTORY_DAYS),
      end: today,
      interval: "month",
    });
  });

  test("every preset is a valid range", () => {
    for (const preset of ["7d", "30d", "90d", "12m", "2y"] as const) {
      assert.equal(rangeError(presetRange(preset, today), today), null, preset);
    }
  });

  test("rangeError mirrors the API's checks", () => {
    const range = presetRange("30d", today);
    assert.equal(rangeError({ ...range, end: "2026-12-18" }, today), "The end date can't be in the future.");
    assert.equal(
      rangeError({ ...range, start: "2026-12-10", end: "2026-12-09" }, today),
      "The start date must be on or before the end date.",
    );
    assert.equal(
      rangeError({ ...range, start: addDays(today, -HISTORY_DAYS - 1) }, today),
      "Analytics go back at most 2 years.",
    );
    assert.equal(rangeError({ ...range, start: "" }, today), "Choose both a start and an end date.");
  });
});

describe("axis ticks", () => {
  test("start at 0 and end at or above the largest value", () => {
    assert.deepEqual(niceTicks(0), [0, 1]);
    assert.deepEqual(niceTicks(1), [0, 1]);
    assert.deepEqual(niceTicks(2), [0, 1, 2]);
    assert.deepEqual(niceTicks(7), [0, 2, 4, 6, 8]);
    assert.deepEqual(niceTicks(1234), [0, 500, 1000, 1500]);
  });

  test("steps are whole clicks", () => {
    for (const max of [1, 3, 9, 17, 99, 250, 12_345]) {
      const ticks = niceTicks(max);
      assert.ok(ticks.every(Number.isInteger), `${max}: ${ticks}`);
      assert.ok(ticks[ticks.length - 1] >= max);
    }
  });
});

describe("labels", () => {
  test("missing values read as Direct or Unknown", () => {
    assert.equal(breakdownLabel("referrer", { value: null, clicks: 1 }), "Direct");
    assert.equal(breakdownLabel("country", { value: null, clicks: 1 }), "Unknown");
  });

  test("codes become names", () => {
    assert.equal(breakdownLabel("country", { value: "DE", clicks: 1 }), "Germany");
    assert.equal(breakdownLabel("language", { value: "de", clicks: 1 }), "German");
    assert.equal(breakdownLabel("device", { value: "mobile", clicks: 1 }), "Phone");
    assert.equal(breakdownLabel("city", { value: "Paris", country_code: "FR", clicks: 1 }), "Paris, FR");
    assert.equal(breakdownLabel("browser", { value: "Firefox", clicks: 1 }), "Firefox");
  });

  test("shares and hours", () => {
    assert.equal(formatShare(1, 300), "<1%");
    assert.equal(formatShare(0, 0), "0%");
    assert.equal(formatShare(1, 3), "33%");
    assert.equal(hourRange(9), "09:00–10:00");
    assert.equal(hourRange(23), "23:00–00:00");
  });
});
