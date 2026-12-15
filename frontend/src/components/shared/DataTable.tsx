import type { ReactNode } from "react";

type DataTableProps = {
  /** Read by screen readers only; describes what the table lists. */
  caption: string;
  columns: string[];
  /** Each row has one cell per column. The first cell is the row header. */
  rows: ReactNode[][];
  /** Minimum width before the table scrolls sideways on small screens. */
  minWidth?: string;
};

/** Outlined data table that scrolls horizontally on small screens instead of widening the page. */
export function DataTable({ caption, columns, rows, minWidth = "32rem" }: DataTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border-2 border-line bg-surface shadow-hard">
      {/* relative: keeps any absolutely positioned sr-only text inside the scroll area. */}
      <div className="relative overflow-x-auto">
        <table className="w-full text-left text-sm" style={{ minWidth }}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b-2 border-line text-xs uppercase tracking-[0.1em] text-muted">
              {columns.map((column) => (
                <th key={column} scope="col" className="px-4 py-3 font-semibold">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-foreground">
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-t border-line-soft align-top first:border-t-0">
                {row.map((cell, cellIndex) =>
                  cellIndex === 0 ? (
                    <th key={cellIndex} scope="row" className="px-4 py-3 font-medium">
                      {cell}
                    </th>
                  ) : (
                    <td key={cellIndex} className="px-4 py-3 leading-relaxed text-muted">
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
