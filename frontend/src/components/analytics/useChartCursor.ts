"use client";

import { useState, type KeyboardEvent } from "react";

/**
 * The mark a chart is pointing at, moved by hover or by arrow keys while the chart has focus, so
 * keyboard users get the same readout as mouse users. `rowLength` makes up/down move by a row
 * (the heatmap); without it, up/down do nothing.
 */
export function useChartCursor(count: number, rowLength?: number) {
  const [active, setActive] = useState<number | null>(null);

  function move(delta: number) {
    setActive((current) => {
      const start = current ?? (delta > 0 ? -1 : count);
      return Math.min(count - 1, Math.max(0, start + delta));
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const steps: Record<string, number | undefined> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: rowLength,
      ArrowUp: rowLength === undefined ? undefined : -rowLength,
    };
    const step = steps[event.key];
    if (step !== undefined) {
      event.preventDefault();
      move(step);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActive(event.key === "Home" ? 0 : count - 1);
    } else if (event.key === "Escape") {
      setActive(null);
    }
  }

  // A stale index (the data shrank) counts as nothing selected.
  const current = active !== null && active < count ? active : null;

  return {
    active: current,
    setActive,
    /** Spread on the focusable chart element. */
    focusProps: {
      tabIndex: 0,
      onKeyDown,
      onFocus: () => setActive((value) => value ?? count - 1),
      onBlur: () => setActive(null),
      onPointerLeave: () => setActive(null),
    },
  };
}
