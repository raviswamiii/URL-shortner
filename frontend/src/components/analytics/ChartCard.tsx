"use client";

import { useId, useState, type ReactNode } from "react";

/** Card shell for every analytics block. */
export const analyticsCardClass = "min-w-0 rounded-2xl border-2 border-line bg-surface p-4 shadow-hard sm:p-5";

type ChartCardProps = {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** The same numbers as a table; adds a "Show table" switch, the chart's accessible twin. */
  table?: ReactNode;
  className?: string;
};

/** A titled analytics card, optionally with a chart/table switch in its header. */
export function ChartCard({ title, description, children, table, className = "" }: ChartCardProps) {
  const [showTable, setShowTable] = useState(false);
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={`${analyticsCardClass} ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 id={headingId} className="font-display text-lg font-bold">
            {title}
          </h3>
          {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
        </div>
        {table ? (
          <button
            type="button"
            onClick={() => setShowTable((value) => !value)}
            aria-pressed={showTable}
            className="shrink-0 rounded-lg border-2 border-line-soft px-2.5 py-1 text-xs font-semibold text-muted transition-colors hover:border-line hover:text-foreground"
          >
            {showTable ? "Show chart" : "Show table"}
          </button>
        ) : null}
      </div>
      {table && showTable ? table : children}
    </section>
  );
}

/** Scrollable table shell shared by the chart table views. */
export function DataTable({ caption, head, children }: { caption: string; head: ReactNode; children: ReactNode }) {
  return (
    <div className="max-h-80 overflow-auto rounded-xl border-2 border-line-soft">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-lavender-soft text-xs text-muted">{head}</thead>
        <tbody className="divide-y divide-line-soft">{children}</tbody>
      </table>
    </div>
  );
}
