import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import {
  ArrowRightIcon,
  ChartIcon,
  CodeIcon,
  GlobeIcon,
  PencilIcon,
  QrCodeIcon,
  RepeatIcon,
  type IconProps,
} from "@/components/ui/icons";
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
  Icon: ComponentType<IconProps>;
  visual: ReactNode;
  /** Grid span classes: tiles have different sizes so the most important features stand out. */
  spanClass: string;
  /** Pastel background for the preview, so neighbouring tiles are easy to tell apart. */
  tintClass: string;
  /** Wide tiles put the text beside the preview instead of under it. */
  wide?: boolean;
};

const tiles: FeatureTile[] = [
  {
    title: "Click analytics",
    body: "See clicks over time, referrers, locations, languages, devices and the times people click most.",
    Icon: ChartIcon,
    visual: <AnalyticsVisual />,
    tintClass: "bg-lavender",
    spanClass: "sm:col-span-2 lg:col-span-4",
  },
  {
    title: "Custom back-halves",
    body: "Replace random codes with words people can read and remember.",
    Icon: PencilIcon,
    visual: <AliasVisual />,
    tintClass: "bg-pink/45 dark:bg-pink/15",
    spanClass: "lg:col-span-2",
  },
  {
    title: "QR codes",
    body: "Download a QR code for any link, ready for print, packaging and slides.",
    Icon: QrCodeIcon,
    visual: <QrVisual />,
    tintClass: "bg-accent/40 dark:bg-accent/15",
    spanClass: "lg:col-span-2",
  },
  {
    title: "Branded domains",
    body: "Use your own domain so every short link carries your name.",
    Icon: GlobeIcon,
    visual: <DomainVisual />,
    tintClass: "bg-lavender",
    spanClass: "lg:col-span-2",
  },
  {
    title: "Editable destinations",
    body: "Change where a link points, or set it to expire after 90 days or on a date you pick.",
    Icon: RepeatIcon,
    visual: <EditVisual />,
    tintClass: "bg-pink/45 dark:bg-pink/15",
    spanClass: "lg:col-span-2",
  },
  {
    title: "Developer API",
    body: "Create links and read click statistics from your own apps with an API key.",
    Icon: CodeIcon,
    visual: <ApiVisual />,
    tintClass: "bg-accent/40 dark:bg-accent/15",
    spanClass: "sm:col-span-2 lg:col-span-6",
    wide: true,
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

        <ul className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {tiles.map(({ title, body, Icon, visual, tintClass, spanClass, wide }) => (
            <li
              key={title}
              className={`reveal flex min-w-0 flex-col gap-6 p-3 shadow-hard ${cardClass} ${cardHoverClass} ${spanClass} ${
                wide ? "lg:flex-row lg:items-center" : ""
              }`}
            >
              <div
                aria-hidden="true"
                // flex-1 lets the preview fill the tile, so tiles in one row line up whatever their preview height.
                className={`flex min-w-0 flex-1 flex-col justify-center rounded-2xl border-2 border-line p-5 ${tintClass} ${
                  wide ? "lg:order-last lg:w-1/2 lg:flex-none" : ""
                }`}
              >
                {visual}
              </div>
              <div className={`px-3 pb-3 ${wide ? "lg:flex-1 lg:px-6" : ""}`}>
                <h3 className="flex items-center gap-2 text-lg font-bold">
                  <Icon width={18} height={18} className="shrink-0 text-muted" />
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted">Previews show example data.</p>
      </div>
    </section>
  );
}
