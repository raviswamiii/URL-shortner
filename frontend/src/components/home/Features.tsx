import Link from "next/link";
import { IconCardGrid, type IconItem } from "@/components/shared/IconCardGrid";
import {
  ChartIcon,
  CodeIcon,
  GlobeIcon,
  PencilIcon,
  QrCodeIcon,
  RepeatIcon,
} from "@/components/ui/icons";
import { containerClass, eyebrowClass } from "@/components/ui/styles";

const features: IconItem[] = [
  {
    title: "Custom back-halves",
    body: "Replace random codes with words people can read and remember, like /launch.",
    Icon: PencilIcon,
  },
  {
    title: "Click analytics",
    body: "See clicks, referrers, locations, languages, devices and the times people click most.",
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
    title: "Developer API",
    body: "Create links and read click statistics from your own apps with an API key.",
    Icon: CodeIcon,
  },
  {
    title: "Editable destinations",
    body: "Change where a link points, or set it to expire after 90 days or on a date you pick.",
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
          <div className="max-w-lg lg:justify-self-end">
            <p className="text-lg leading-relaxed text-muted">
              Shortening is the first step. The rest is knowing what happened next and changing
              course without starting over.
            </p>
            <p className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
              <Link href="/features" className="font-semibold underline underline-offset-4">
                See all features
              </Link>
              <Link href="/how-it-works" className="font-semibold underline underline-offset-4">
                How it works
              </Link>
            </p>
          </div>
        </div>

        <IconCardGrid items={features} className="mt-12" />
      </div>
    </section>
  );
}
