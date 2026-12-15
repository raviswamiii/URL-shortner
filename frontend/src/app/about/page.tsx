import { siteConfig } from "@/config/site";
import { CallToAction } from "@/components/shared/CallToAction";
import { IconCardGrid, type IconItem } from "@/components/shared/IconCardGrid";
import { PageHeader } from "@/components/shared/PageHeader";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { ChartIcon, PencilIcon, RepeatIcon } from "@/components/ui/icons";
import {
  containerClass,
  highlightClass,
  panelClass,
  panelPaddingClass,
  sectionSpacingClass,
} from "@/components/ui/styles";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "About us",
  description: `Why ${siteConfig.name} exists and the ideas behind every feature.`,
  path: "/about",
});

const principles: IconItem[] = [
  {
    title: "Readable by default",
    body: "A link should say where it goes. Custom back-halves and your own domain make that possible.",
    Icon: PencilIcon,
  },
  {
    title: "Numbers you can act on",
    body: "Analytics should answer simple questions: how many people clicked, where they came from, and when.",
    Icon: ChartIcon,
  },
  {
    title: "Change without starting over",
    body: "Plans change. Edit a destination or set an expiry date without reprinting or reposting.",
    Icon: RepeatIcon,
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About us"
        title={
          <>
            Links that
            <br />
            <span className={highlightClass}>explain themselves</span>
          </>
        }
        description={`${siteConfig.name} turns long web addresses into short links that are easy to read, easy to share and easy to measure.`}
      />

      <section aria-labelledby="story-title" className={sectionSpacingClass}>
        <div className={`${containerClass} grid gap-10 lg:grid-cols-2 lg:gap-16`}>
          <SectionHeading id="story-title" eyebrow="Why we exist" title="Long links get in the way" />
          <div className="reveal space-y-5 text-lg leading-relaxed text-muted">
            <p>
              A long web address breaks across lines in a message, gets cut off on a slide and is
              impossible to read out loud. Once it has been shared, it also tells you nothing about
              who opened it.
            </p>
            <p>
              {siteConfig.name} fixes both problems. Every short link is readable, can carry your own
              domain, and reports how many people clicked, where they came from and when.
            </p>
            <p>
              And when a plan changes after a link is out in the world, you change where it points
              instead of starting again.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="principles-title" className={sectionSpacingClass}>
        <div className={containerClass}>
          <div className={`${panelClass} ${panelPaddingClass}`}>
            <SectionHeading
              id="principles-title"
              eyebrow="What we believe"
              title="Three ideas behind every feature"
            />
            <IconCardGrid items={principles} className="mt-10 sm:mt-12" />
          </div>
        </div>
      </section>

      <CallToAction
        title="Have a question for us?"
        description="Send us a message, or start by shortening your first link."
        secondaryLink={{ label: "Contact us", href: "/contact" }}
      />
    </>
  );
}
