import { siteConfig } from "@/config/site";
import { ArrowUpIcon, LinkIcon, QrCodeIcon } from "@/components/ui/icons";
import { BreakableUrl } from "@/components/ui/BreakableUrl";

/*
 * Illustrative link card for the hero. All values are example data,
 * labelled as such in the caption; nothing here is fetched.
 */
const shortLink = `${siteConfig.name.toLowerCase()}/launch`;
const destination =
  "https://yourstore.example.com/collections/autumn-launch?utm_source=newsletter&utm_medium=email";

const totals = [
  { label: "Clicks", value: "8,214" },
  { label: "Countries", value: "23" },
  { label: "Top source", value: "Email" },
];

const dailyClicks = [312, 420, 388, 506, 471, 598, 655, 702, 640, 811, 764, 905, 872, 1040];
const maxDailyClicks = Math.max(...dailyClicks);

const floatingChipClass =
  "absolute hidden items-center gap-2 rounded-2xl border-2 border-line bg-surface px-3.5 py-2.5 text-sm font-semibold shadow-hard-sm lg:flex";

export function HeroPreview() {
  return (
    <div className="relative min-w-0 animate-rise [animation-delay:120ms]">
      {/* The hero card keeps the hard offset shadow: the one signature element on the page. */}
      <figure className="rounded-3xl border-2 border-line bg-surface p-5 shadow-hard-lg sm:p-7">
        <div className="flex items-center gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-contrast">
            <LinkIcon width={20} height={20} strokeWidth={2.5} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-base font-medium wrap-anywhere sm:text-lg">
              <BreakableUrl text={shortLink} />
            </p>
            <p className="truncate font-mono text-xs text-muted">{destination}</p>
          </div>
          {/* Hidden on the narrowest phones, where it would push the short link onto two lines. */}
          <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-accent/25 px-2.5 py-1 text-xs font-semibold min-[360px]:inline-flex">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-accent ring-2 ring-accent/40" />
            Active
          </span>
        </div>

        {/*
         * Sized by the card's own width (container queries), not the screen's: three tiles when
         * there is room, label/value rows when the card is very narrow.
         */}
        <div className="@container mt-6">
          <dl className="grid grid-cols-1 gap-2 @3xs:grid-cols-3 @md:gap-3">
            {totals.map((total) => (
              <div
                key={total.label}
                className="flex min-w-0 items-baseline justify-between gap-3 rounded-2xl bg-lavender-soft px-3 py-2.5 @3xs:block @3xs:px-2.5 @3xs:py-3 @xs:px-3 @md:px-4"
              >
                <dt className="text-xs text-muted">{total.label}</dt>
                <dd className="font-display text-lg font-bold tracking-tight @3xs:mt-1 @xs:text-xl @md:text-2xl">
                  {total.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-6 flex items-baseline justify-between">
          <p className="text-sm font-semibold">Clicks</p>
          <p className="text-xs text-muted">Last 14 days</p>
        </div>
        <div aria-hidden="true" className="mt-3 flex h-36 items-end gap-1.5">
          {dailyClicks.map((clicks, index) => (
            <div
              key={index}
              className={`flex-1 rounded-t-lg ${
                index === dailyClicks.length - 1 ? "bg-accent" : "bg-lavender"
              }`}
              style={{ height: `${(clicks / maxDailyClicks) * 100}%` }}
            />
          ))}
        </div>

        <figcaption className="mt-4 text-xs text-muted">Example data for illustration.</figcaption>
      </figure>

      {/* Floating detail chips (example data), shown on wide screens only. */}
      <p aria-hidden="true" className={`${floatingChipClass} -left-8 -top-5 animate-float`}>
        <QrCodeIcon width={18} height={18} />
        QR code ready
      </p>
      <p
        aria-hidden="true"
        className={`${floatingChipClass} -right-5 -bottom-5 animate-float [animation-delay:-3s]`}
      >
        <span className="inline-flex size-6 items-center justify-center rounded-full bg-accent text-accent-contrast">
          <ArrowUpIcon width={14} height={14} strokeWidth={2.5} />
        </span>
        +19% this week
      </p>
    </div>
  );
}
