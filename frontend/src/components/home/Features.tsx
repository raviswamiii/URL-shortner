import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRightIcon } from "@/components/ui/icons";
import {
  AliasVisual,
  AnalyticsVisual,
  ApiVisual,
  DomainVisual,
  EditVisual,
  QrVisual,
} from "./BentoVisuals";
import {
  cardClass,
  cardHoverClass,
  containerClass,
  sectionSpacingClass,
  sectionTitleClass,
  textLinkClass,
} from "@/components/ui/styles";

type FeatureTile = {
  title: string;
  body: string;
  visual: ReactNode;
  /** Pastel background for the preview. The second row is offset so no column repeats a colour. */
  tintClass: string;
};

const lavender = "bg-lavender";
const pink = "bg-pink/45 dark:bg-pink/15";
const lime = "bg-accent/40 dark:bg-accent/15";

const tiles: FeatureTile[] = [
  {
    title: "Click analytics",
    body: "See clicks over time, referrers, locations, languages, devices and the times people click most.",
    visual: <AnalyticsVisual />,
    tintClass: lavender,
  },
  {
    title: "Custom back-halves",
    body: "Replace random codes with words people can read and remember.",
    visual: <AliasVisual />,
    tintClass: pink,
  },
  {
    title: "QR codes",
    body: "Download a QR code for any link, ready for print, packaging and slides.",
    visual: <QrVisual />,
    tintClass: lime,
  },
  {
    title: "Branded domains",
    body: "Use your own domain so every short link carries your name.",
    visual: <DomainVisual />,
    tintClass: pink,
  },
  {
    title: "Editable destinations",
    body: "Change where a link points, or set it to expire after 90 days or on a date you pick.",
    visual: <EditVisual />,
    tintClass: lime,
  },
  {
    title: "Developer API",
    body: "Create links and read click statistics from your own apps with an API key.",
    visual: <ApiVisual />,
    tintClass: lavender,
  },
];

export function Features() {
  return (
    <section aria-labelledby="features-title" className={sectionSpacingClass}>
      <div className={containerClass}>
        <div className="grid items-end gap-6 lg:grid-cols-2">
          <h2 id="features-title" className={`reveal ${sectionTitleClass}`}>
            Everything a link needs after you share it
          </h2>
          <div className="reveal max-w-lg lg:justify-self-end">
            <p className="text-lg leading-relaxed text-muted">
              Shortening is the first step. The rest is knowing what happened next and changing
              course without starting over.
            </p>
            <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
              <Link href="/features" className={textLinkClass}>
                See all features
                <ArrowRightIcon width={16} height={16} />
              </Link>
              <Link href="/how-it-works" className={textLinkClass}>
                How it works
              </Link>
            </p>
          </div>
        </div>

        <ul className="mt-10 grid grid-cols-1 gap-5 sm:mt-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {tiles.map(({ title, body, visual, tintClass }) => (
            <li
              key={title}
              className={`reveal flex min-w-0 flex-col overflow-hidden shadow-hard ${cardClass} ${cardHoverClass}`}
            >
              <div
                aria-hidden="true"
                // A fixed preview height keeps every title in a row on the same line.
                className={`flex h-52 shrink-0 flex-col justify-center border-b-2 border-line p-6 ${tintClass}`}
              >
                {visual}
              </div>
              <div className="p-6">
                <h3 className="text-lg font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-xs text-muted">Previews show example data.</p>
      </div>
    </section>
  );
}
