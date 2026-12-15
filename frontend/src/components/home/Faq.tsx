import Link from "next/link";
import { generalFaqs } from "@/content/faqs";
import { FaqList } from "@/components/shared/FaqList";
import { ArrowRightIcon } from "@/components/ui/icons";
import {
  containerClass,
  sectionLeadClass,
  sectionSpacingClass,
  sectionTitleClass,
  textLinkClass,
} from "@/components/ui/styles";

export function Faq() {
  return (
    <section aria-labelledby="faq-title" className={`border-t border-line-soft ${sectionSpacingClass}`}>
      <div className={`${containerClass} grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16`}>
        <div className="reveal">
          <h2 id="faq-title" className={sectionTitleClass}>
            Questions, answered
          </h2>
          <p className={sectionLeadClass}>The short version of what people ask most.</p>
          <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/faq" className={textLinkClass}>
              See all questions
              <ArrowRightIcon width={16} height={16} />
            </Link>
            <Link href="/contact" className={textLinkClass}>
              Contact us
            </Link>
          </p>
        </div>

        <FaqList items={generalFaqs} />
      </div>
    </section>
  );
}
