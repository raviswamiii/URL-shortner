import Link from "next/link";
import { analyticsHref, splitUrl } from "@/components/dashboard/linkDisplay";
import type { TopLink } from "@/lib/analytics";
import { ChartCard } from "./ChartCard";
import { formatShare } from "./labels";

/** The most-clicked links in the period; each opens that link's own analytics. */
export function TopLinksTable({ links, total }: { links: TopLink[]; total: number }) {
  return (
    <ChartCard title="Top links" description="Your most-clicked links in this period. Open one for its own numbers.">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Most-clicked links</caption>
          <thead className="border-b-2 border-line-soft text-xs text-muted">
            <tr>
              <th scope="col" className="py-2 pr-3 font-semibold">
                Link
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">
                Destination
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-semibold">
                Clicks
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {links.map((link) => {
              const destination = splitUrl(link.url);
              return (
                <tr key={link.id}>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <Link
                      href={analyticsHref(link.id)}
                      className="font-mono font-semibold underline decoration-line-soft decoration-2 underline-offset-4 hover:decoration-foreground"
                    >
                      {link.short_code}
                    </Link>
                  </td>
                  <td className="w-full max-w-0 px-3 py-3">
                    <span className="block truncate" title={link.url}>
                      {destination.host}
                      <span className="text-muted">{destination.rest}</span>
                    </span>
                  </td>
                  <td className="py-3 pl-3 text-right font-mono whitespace-nowrap tabular-nums">
                    {link.clicks.toLocaleString("en-US")}
                    <span className="ml-2 text-xs text-muted">{formatShare(link.clicks, total)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </ChartCard>
  );
}
