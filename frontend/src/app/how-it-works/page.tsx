import type { ComponentType } from "react";
import Link from "next/link";
import { CallToAction } from "@/components/shared/CallToAction";
import { PageHeader } from "@/components/shared/PageHeader";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { StepList, type Step } from "@/components/shared/StepList";
import { CheckList } from "@/components/ui/CheckList";
import { ChartIcon, LinkIcon, PencilIcon, QrCodeIcon, type IconProps } from "@/components/ui/icons";
import {
  cardClass,
  cardHoverClass,
  containerClass,
  highlightClass,
  panelClass,
  panelPaddingClass,
  sectionSpacingClass,
  textLinkClass,
  tintClasses,
} from "@/components/ui/styles";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "How it works",
  description: `From a long URL to a short link you can share and measure, in four steps with ${siteConfig.name}.`,
  path: "/how-it-works",
});

type JourneyStep = {
  title: string;
  body: string;
  Icon: ComponentType<IconProps>;
};

const shortName = siteConfig.name.toLowerCase();

const journey: JourneyStep[] = [
  {
    title: "Paste a long URL",
    body: "Drop any web address that starts with http:// or https:// into the form. We check it is valid before shortening.",
    Icon: LinkIcon,
  },
  {
    title: "Make it yours",
    body: "Keep the generated code or choose an alias. Add your own domain, tags, and an expiry: never, after 90 days, or on a date you pick.",
    Icon: PencilIcon,
  },
  {
    title: "Share it anywhere",
    body: "Copy the short link in one click, or download a QR code for print, packaging and slides.",
    Icon: QrCodeIcon,
  },
  {
    title: "Track every click",
    body: "Watch clicks arrive and see where they came from, which devices people use and when they click most.",
    Icon: ChartIcon,
  },
];

const redirectSteps: Step[] = [
  {
    title: "Someone opens the short link",
    body: `They tap ${shortName}/launch in a message, scan its QR code or click it on a web page.`,
  },
  {
    title: `${siteConfig.name} looks it up`,
    body: "We find the destination for that code and check the link is still active.",
  },
  {
    title: "The click is recorded",
    body: "We note the time and the details listed below, without identifying the person.",
  },
  {
    title: "They arrive at the destination",
    body: "The visitor is sent straight on. If the link has expired or been deleted, they see a clear message instead.",
  },
];

const recordedDetails = [
  "Date and time of the click",
  "Referring website",
  "Approximate location",
  "Device language",
  "Device type",
  "Operating system and browser",
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHeader
        eyebrow="How it works"
        title={
          <>
            From long URL to
            <br />
            <span className={highlightClass}>short link</span>
          </>
        }
        description="Four steps take you from a long web address to a short link you can share anywhere and measure."
      />

      <section aria-labelledby="journey-title" className={sectionSpacingClass}>
        <div className={containerClass}>
          <SectionHeading
            id="journey-title"
            eyebrow="Four steps"
            title="Create, customise, share, track"
          />
          <ol className="mt-10 grid grid-cols-1 gap-5 sm:mt-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {journey.map(({ title, body, Icon }, index) => (
              <li key={title} className={`reveal flex min-w-0 flex-col p-6 shadow-hard ${cardClass} ${cardHoverClass}`}>
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex size-12 items-center justify-center rounded-2xl border-2 border-line ${
                      tintClasses[index % tintClasses.length]
                    }`}
                  >
                    <Icon />
                  </span>
                  <span className="font-mono text-sm font-medium text-muted">Step {index + 1}</span>
                </div>
                <h3 className="mt-6 text-lg font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="redirect-title" className={sectionSpacingClass}>
        <div className={containerClass}>
          <div className={`${panelClass} ${panelPaddingClass} grid gap-10 lg:grid-cols-2 lg:gap-16`}>
            <div>
              <SectionHeading
                id="redirect-title"
                eyebrow="Behind the link"
                title="What happens when someone clicks"
                description="The whole trip takes a fraction of a second."
              />
              <StepList steps={redirectSteps} className="mt-10" />
            </div>

            <div className={`reveal self-start p-6 shadow-hard-lg sm:p-8 ${cardClass}`}>
              <h3 className="text-xl font-bold">What we record for each click</h3>
              <CheckList items={recordedDetails} className="mt-6" />
              <p className="mt-6 text-sm leading-relaxed text-muted">
                Link owners never see IP addresses. Read the{" "}
                <Link href="/privacy" className={textLinkClass}>
                  privacy policy
                </Link>{" "}
                for details.
              </p>
            </div>
          </div>
        </div>
      </section>

      <CallToAction
        title="Try it with your own link."
        description="Paste a URL to see the four steps in action, or see everything else you can do."
        secondaryLink={{ label: "See features", href: "/features" }}
      />
    </>
  );
}
