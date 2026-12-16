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

/**
 * Outlined data table. On phones each row becomes a block (the first cell as its title, the other
 * cells labelled with their column), so nothing has to scroll sideways; from `sm` it is a table,
 * which still scrolls rather than widen the page if `minWidth` doesn't fit.
 */
export function DataTable({ caption, columns, rows, minWidth = "32rem" }: DataTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border-2 border-line bg-surface shadow-hard">
      {/* `!`: beats the bulleted-list styles that document pages (DocLayout) give every nested <ul>. */}
      <ul aria-label={caption} className="list-none! space-y-0! divide-y divide-line-soft pl-0! sm:hidden">
        {rows.map(([title, ...cells], rowIndex) => (
          <li key={rowIndex} className="px-4 py-4 text-sm">
            <p className="font-medium wrap-anywhere text-foreground">{title}</p>
            <dl className="mt-2 space-y-2">
              {cells.map((cell, cellIndex) => (
                <div key={cellIndex}>
                  <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">
                    {columns[cellIndex + 1]}
                  </dt>
                  <dd className="mt-0.5 leading-relaxed wrap-anywhere text-muted">{cell}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      {/* relative: keeps any absolutely positioned sr-only text inside the scroll area. */}
      <div className="relative hidden overflow-x-auto sm:block">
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
