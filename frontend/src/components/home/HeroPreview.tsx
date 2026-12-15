import { siteConfig } from "@/config/site";

/*
 * Illustrative link card for the hero. All values are example data,
 * labelled as such in the caption; nothing here is fetched.
 */
const shortLink = `${siteConfig.name.toLowerCase()}/launch`;
const destination =
  "https://yourstore.example.com/collections/autumn-launch?utm_source=newsletter&utm_medium=email";

const totals = [
  { label: "Clicks", value: "8,214" },
  { label: "Unique", value: "6,032" },
  { label: "Top source", value: "Email" },
];

const dailyClicks = [312, 420, 388, 506, 471, 598, 655, 702, 640, 811, 764, 905, 872, 1040];
const maxDailyClicks = Math.max(...dailyClicks);

export function HeroPreview() {
  return (
    <figure className="min-w-0 rounded-2xl border-2 border-line bg-surface p-5 shadow-hard-lg sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Short link</p>
          <p className="mt-1 truncate font-mono text-lg font-medium">{shortLink}</p>
        </div>
        <span className="shrink-0 rounded-full border-2 border-line bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-contrast">
          Active
        </span>
      </div>

      <p className="mt-3 truncate rounded-lg bg-lavender-soft px-3 py-2 font-mono text-xs text-muted">
        → {destination}
      </p>

      <dl className="mt-5 grid grid-cols-3 divide-x-2 divide-line rounded-xl border-2 border-line">
        {totals.map((total) => (
          <div key={total.label} className="min-w-0 px-3 py-3">
            <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
              {total.label}
            </dt>
            <dd className="mt-1 truncate font-display text-xl font-bold">{total.value}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-5 text-xs font-semibold text-muted">Clicks, last 14 days</p>
      <div aria-hidden="true" className="mt-3 flex h-32 items-end gap-1.5">
        {dailyClicks.map((clicks, index) => (
          <div
            key={index}
            className={`flex-1 rounded-t-md border-2 border-line ${
              index === dailyClicks.length - 1 ? "bg-accent" : "bg-lavender"
            }`}
            style={{ height: `${(clicks / maxDailyClicks) * 100}%` }}
          />
        ))}
      </div>

      <figcaption className="mt-4 text-xs text-muted">Example data for illustration.</figcaption>
    </figure>
  );
}
