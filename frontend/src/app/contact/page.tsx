import Link from "next/link";
import { generalFaqs } from "@/content/faqs";
import { ContactForm } from "@/components/contact/ContactForm";
import { CallToAction } from "@/components/shared/CallToAction";
import { FaqList } from "@/components/shared/FaqList";
import { PageHeader } from "@/components/shared/PageHeader";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { CheckList } from "@/components/ui/CheckList";
import { containerClass, highlightClass, sectionSpacingClass, textLinkClass } from "@/components/ui/styles";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Contact us",
  description: "Ask about plans, branded domains or a link that isn't working, or report a harmful short link.",
  path: "/contact",
});

const beforeYouWrite = [
  "Include the short link you are asking about, if there is one.",
  "For a problem, tell us what you expected and what happened instead.",
  "To report a harmful link, paste the full short link so it can be reviewed.",
];

export default function ContactPage() {
  return (
    <>
      <PageHeader
        eyebrow="Contact us"
        title={
          <>
            Get in <span className={highlightClass}>touch</span>
          </>
        }
        description="Ask about plans, branded domains or a link that isn't working. You can also report a short link that leads somewhere harmful."
      />

      <section aria-label="Contact form" className={sectionSpacingClass}>
        <div className={`${containerClass} grid gap-10 lg:grid-cols-[1.4fr_0.8fr] lg:gap-16`}>
          <div className="min-w-0">
            <ContactForm />
          </div>

          <aside aria-labelledby="before-title" className="space-y-6 self-start">
            <div className="rounded-3xl border-2 border-line bg-lavender p-6 shadow-hard sm:p-7">
              <h2 id="before-title" className="text-lg font-bold">
                Before you write
              </h2>
              <CheckList items={beforeYouWrite} className="mt-5 text-sm" />
            </div>
            <p className="text-sm leading-relaxed text-muted">
              Your question might already be answered in the{" "}
              <a href="#faq" className={textLinkClass}>
                common questions
              </a>{" "}
              below.
            </p>
          </aside>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-title" className={`scroll-mt-20 border-t border-line-soft ${sectionSpacingClass}`}>
        <div className={`${containerClass} grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16`}>
          <div>
            <SectionHeading id="faq-title" eyebrow="FAQ" title="Common questions" />
            <Link href="/faq" className={`mt-6 ${textLinkClass}`}>
              See all questions
            </Link>
          </div>
          <FaqList items={generalFaqs} />
        </div>
      </section>

      <CallToAction />
    </>
  );
}
