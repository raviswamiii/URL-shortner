import { CheckIcon } from "@/components/ui/icons";
import {
  cardClass,
  containerClass,
  panelClass,
  panelPaddingClass,
  sectionLeadClass,
  sectionSpacingClass,
  sectionTitleClass,
} from "@/components/ui/styles";

type LinkStatus = "Active" | "Expired";

type SampleLink = {
  slug: string;
  destination: string;
  clicks: number;
  /** Percentage change against the previous 30 days; null when the link has no comparable period. */
  change: number | null;
  status: LinkStatus;
};

const statusStyles: Record<LinkStatus, { pill: string; dot: string }> = {
  Active: { pill: "bg-accent text-accent-contrast", dot: "bg-accent-contrast" },
  Expired: { pill: "bg-pink text-accent-contrast", dot: "bg-accent-contrast" },
};

// Example data for illustration; labelled in the table footer.
const sampleLinks: SampleLink[] = [
  { slug: "/launch", destination: "yourstore.example.com/collections/autumn", clicks: 8214, change: 12, status: "Active" },
  { slug: "/spring-menu", destination: "cafe.example.com/menu/spring", clicks: 3902, change: 4, status: "Active" },
  { slug: "/podcast-42", destination: "podcast.example.com/episodes/42", clicks: 2118, change: 22, status: "Active" },
  { slug: "/hiring", destination: "careers.example.com/open-roles", clicks: 1377, change: -3, status: "Active" },
  { slug: "/webinar-0412", destination: "events.example.com/webinars/0412", clicks: 642, change: null, status: "Expired" },
];

const highlights = [
  "Clicks and unique visitors for every link",
  "Trends by day, week and month",
  "Referrers, locations, languages and devices",
  "The days and times people click most",
];

function formatChange(change: number | null): string {
  if (change === null) return "—";
  return change > 0 ? `+${change}%` : `−${Math.abs(change)}%`;
}

export function AnalyticsShowcase() {
  return (
    <section aria-labelledby="analytics-title" className={sectionSpacingClass}>
      <div className={containerClass}>
        {/* Rounded inset panel instead of a full-width band. */}
        <div className={`${panelClass} ${panelPaddingClass}`}>
          <div className="grid items-center gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div className="reveal">
              <h2 id="analytics-title" className={sectionTitleClass}>
                See which links are doing the work
              </h2>
              <p className={sectionLeadClass}>
                Every link reports its own numbers, so you can tell which channel, campaign or post
                actually brought people in.
              </p>
              <ul className="mt-8 space-y-3">
                {highlights.map((highlight) => (
                  <li key={highlight} className="flex items-start gap-3 font-medium">
                    <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-contrast">
                      <CheckIcon width={14} height={14} strokeWidth={3} />
                    </span>
                    {highlight}
                  </li>
                ))}
              </ul>
            </div>

            <div className={`reveal min-w-0 overflow-hidden ${cardClass} shadow-hard-lg`}>
              <div className="flex items-center justify-between px-6 py-5">
                <p className="font-display text-lg font-bold">Your links</p>
                <span className="rounded-full bg-lavender-soft px-3 py-1 text-xs font-semibold text-muted">
                  Last 30 days
                </span>
              </div>

              {/*
                Sized to fit its card at any width: the link column takes what is left and cuts long
                text with "…"; "Change" shows from a 28rem card. relative: keeps the sr-only caption inside.
              */}
              <div className="@container relative">
                <table className="w-full text-sm [&_:is(th,td):first-child]:pl-4 [&_:is(th,td):last-child]:pr-4 @md:[&_:is(th,td):first-child]:pl-6 @md:[&_:is(th,td):last-child]:pr-6">
                  <caption className="sr-only">Example performance of five short links</caption>
                  <thead>
                    <tr className="border-y border-line-soft text-left text-xs text-muted">
                      <th scope="col" className="px-3 py-3 @md:px-4 font-medium">Link</th>
                      <th scope="col" className="px-3 py-3 @md:px-4 text-right font-medium">Clicks</th>
                      <th scope="col" className="hidden px-3 py-3 @md:px-4 text-right font-medium @md:table-cell">Change</th>
                      <th scope="col" className="hidden px-3 py-3 @md:px-4 font-medium @xs:table-cell">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft">
                    {sampleLinks.map((link) => (
                      <tr key={link.slug} className="transition-colors hover:bg-lavender-soft/60">
                        <td className="w-full max-w-0 px-3 py-4 @md:px-4">
                          <span className="flex items-center gap-2">
                            {/* Below a 20rem card the Status column hides; this dot and hidden text stand in for it. */}
                            <span
                              aria-hidden="true"
                              className={`size-2.5 shrink-0 rounded-full border-2 border-line @xs:hidden ${statusStyles[link.status].pill}`}
                            />
                            <span className="sr-only @xs:hidden">{link.status}: </span>
                            <span className="truncate font-mono font-medium">{link.slug}</span>
                          </span>
                          <span className="block truncate text-xs text-muted">{link.destination}</span>
                        </td>
                        <td className="px-3 py-4 @md:px-4 text-right font-mono font-medium">
                          {link.clicks.toLocaleString("en-US")}
                        </td>
                        <td className="hidden px-3 py-4 @md:px-4 text-right font-mono text-muted @md:table-cell">{formatChange(link.change)}</td>
                        <td className="hidden px-3 py-4 @md:px-4 @xs:table-cell">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-line px-2.5 py-0.5 text-xs font-semibold ${statusStyles[link.status].pill}`}
                          >
                            <span aria-hidden="true" className={`size-1.5 rounded-full ${statusStyles[link.status].dot}`} />
                            {link.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="border-t border-line-soft px-6 py-3 text-xs text-muted">Example data for illustration.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
