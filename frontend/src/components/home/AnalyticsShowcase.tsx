import { CheckList } from "@/components/ui/CheckList";
import { StatusPill, type StatusTone } from "@/components/ui/StatusPill";
import { containerClass, eyebrowClass } from "@/components/ui/styles";

type LinkStatus = "Active" | "Expired";

type SampleLink = {
  slug: string;
  destination: string;
  clicks: number;
  /** Percentage change against the previous 30 days; null when the link has no comparable period. */
  change: number | null;
  status: LinkStatus;
};

const statusTones: Record<LinkStatus, StatusTone> = {
  Active: "positive",
  Expired: "attention",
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
    <section
      aria-labelledby="analytics-title"
      className="border-y-2 border-line bg-lavender-soft py-20 sm:py-24"
    >
      <div className={`${containerClass} grid items-center gap-12 lg:grid-cols-[0.85fr_1.15fr]`}>
        <div>
          <p className={eyebrowClass}>Analytics</p>
          <h2
            id="analytics-title"
            className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-[2.6rem]"
          >
            See which links are doing the work
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-muted">
            Every link reports its own numbers, so you can tell which channel, campaign or post
            actually brought people in.
          </p>
          <CheckList items={highlights} className="mt-8" />
        </div>

        <div className="min-w-0 overflow-hidden rounded-2xl border-2 border-line bg-surface">
          <div className="flex items-center justify-between border-b-2 border-line px-5 py-4">
            <p className="font-display font-bold">Your links</p>
            <span className="rounded-lg border-2 border-line px-2 py-0.5 text-xs font-semibold">
              Last 30 days
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <caption className="sr-only">Example performance of five short links</caption>
              <thead>
                <tr className="text-left text-xs uppercase tracking-[0.1em] text-muted">
                  <th scope="col" className="px-5 py-3 font-semibold">Link</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Clicks</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Change</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {sampleLinks.map((link) => (
                  <tr key={link.slug} className="border-t-2 border-line/10">
                    <td className="max-w-[16rem] px-5 py-3.5">
                      <span className="block font-mono font-medium">{link.slug}</span>
                      <span className="block truncate text-xs text-muted">{link.destination}</span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-medium">
                      {link.clicks.toLocaleString("en-US")}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-muted">
                      {formatChange(link.change)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusPill tone={statusTones[link.status]}>{link.status}</StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="border-t-2 border-line px-5 py-3 text-xs text-muted">
            Example data for illustration.
          </p>
        </div>
      </div>
    </section>
  );
}
