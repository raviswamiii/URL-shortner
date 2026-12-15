import type { Metadata } from "next";
import Link from "next/link";
import { shortenFormHref } from "@/config/navigation";
import { generalFaqs, resourceFaqs } from "@/content/faqs";
import { Glossary } from "@/components/resources/Glossary";
import { CallToAction } from "@/components/shared/CallToAction";
import { FaqList } from "@/components/shared/FaqList";
import { InPageNav } from "@/components/shared/InPageNav";
import { PageHeader } from "@/components/shared/PageHeader";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { StepList, type Step } from "@/components/shared/StepList";
import { CheckList } from "@/components/ui/CheckList";
import { buttonClass, containerClass, highlightClass } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "Resources",
  description: "Learn the basics of short links, check a link before you share it, and find answers to common questions.",
};

const sections = [
  { label: "Getting started", href: "#getting-started" },
  { label: "Checklist", href: "#checklist" },
  { label: "Glossary", href: "#glossary" },
  { label: "FAQ", href: "#faq" },
];

const gettingStarted: Step[] = [
  {
    title: "Paste your long URL",
    body: "Copy the full address, including https://, and paste it into the box on the home page.",
  },
  {
    title: "Make it yours",
    body: "Optionally set a custom back-half, choose a branded domain or add an expiry date.",
  },
  {
    title: "Share it and watch the numbers",
    body: "Post the short link anywhere. Clicks appear in its analytics as people open it.",
  },
];

const checklist = [
  "Open the short link once to confirm it lands on the right page.",
  "Use a back-half that describes the destination, not a random code.",
  "Create a separate link for each channel, so analytics show which one worked.",
  "Add an expiry date to links for time-limited offers.",
  "Test printed QR codes from a realistic distance before sending them to print.",
];

export default function ResourcesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Resources"
        title={
          <>
            Guides for <span className={highlightClass}>better links</span>
          </>
        }
        description="Learn the basics, check a link before you share it, and find answers to common questions."
      >
        <InPageNav links={sections} />
      </PageHeader>

      <section
        id="getting-started"
        aria-labelledby="getting-started-title"
        className="scroll-mt-20 py-20 sm:py-24"
      >
        <div className={`${containerClass} grid gap-12 lg:grid-cols-2`}>
          <div>
            <SectionHeading
              id="getting-started-title"
              eyebrow="Getting started"
              title="Your first short link in three steps"
              description="No setup needed. You only need the address of the page you want to share."
            />
            <Link href={shortenFormHref} className={`${buttonClass("primary")} mt-8`}>
              Shorten a link
            </Link>
          </div>
          <StepList steps={gettingStarted} className="lg:pt-10" />
        </div>
      </section>

      <section
        id="checklist"
        aria-labelledby="checklist-title"
        className="scroll-mt-20 border-y-2 border-line bg-lavender-soft py-20 sm:py-24"
      >
        <div className={`${containerClass} grid items-center gap-12 lg:grid-cols-2`}>
          <SectionHeading
            id="checklist-title"
            eyebrow="Checklist"
            title="Check your link before you share it"
            description="A minute of checking saves reprinting a flyer or re-sending an email."
          />
          <div className="rounded-2xl border-2 border-line bg-surface p-6 sm:p-7">
            <CheckList items={checklist} />
          </div>
        </div>
      </section>

      <Glossary />

      <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 border-t-2 border-line py-20 sm:py-24">
        <div className={`${containerClass} grid gap-12 lg:grid-cols-[0.8fr_1.2fr]`}>
          <SectionHeading id="faq-title" eyebrow="FAQ" title="Questions, answered" />
          <FaqList items={[...generalFaqs, ...resourceFaqs]} />
        </div>
      </section>

      <CallToAction />
    </>
  );
}
