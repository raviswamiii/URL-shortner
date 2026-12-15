import type { ComponentType } from "react";
import {
  ChartIcon,
  ClockIcon,
  GlobeIcon,
  PencilIcon,
  QrCodeIcon,
  RepeatIcon,
  type IconProps,
} from "@/components/ui/icons";
import { containerClass, eyebrowClass } from "@/components/ui/styles";

type Feature = {
  title: string;
  body: string;
  Icon: ComponentType<IconProps>;
};

const features: Feature[] = [
  {
    title: "Custom back-halves",
    body: "Replace random codes with words people can read and remember, like /launch.",
    Icon: PencilIcon,
  },
  {
    title: "Click analytics",
    body: "See clicks, unique visitors, referrers, countries and devices for every link.",
    Icon: ChartIcon,
  },
  {
    title: "Branded domains",
    body: "Use your own domain so every short link carries your name.",
    Icon: GlobeIcon,
  },
  {
    title: "QR codes",
    body: "Download a QR code for any link, ready for print, packaging and slides.",
    Icon: QrCodeIcon,
  },
  {
    title: "Link expiry",
    body: "Set an end date so campaign links stop working when the campaign does.",
    Icon: ClockIcon,
  },
  {
    title: "Editable destinations",
    body: "Change where a link points without reprinting or reposting it.",
    Icon: RepeatIcon,
  },
];

export function Features() {
  return (
    <section aria-labelledby="features-title" className="py-20 sm:py-24">
      <div className={containerClass}>
        <div className="grid items-end gap-6 lg:grid-cols-2">
          <div>
            <p className={eyebrowClass}>Features</p>
            <h2
              id="features-title"
              className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-[2.6rem]"
            >
              Everything a link needs after you share it
            </h2>
          </div>
          <p className="max-w-lg text-lg leading-relaxed text-muted lg:justify-self-end">
            Shortening is the first step. The rest is knowing what happened next and changing
            course without starting over.
          </p>
        </div>

        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ title, body, Icon }) => (
            <li key={title} className="rounded-2xl border-2 border-line bg-surface p-6">
              <span className="inline-flex size-11 items-center justify-center rounded-xl border-2 border-line bg-lavender">
                <Icon />
              </span>
              <h3 className="mt-5 text-lg font-bold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
