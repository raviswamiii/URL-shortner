import Link from "next/link";
import { generalFaqs } from "@/content/faqs";
import { FaqList } from "@/components/shared/FaqList";
import { containerClass, eyebrowClass } from "@/components/ui/styles";

export function Faq() {
  return (
    <section aria-labelledby="faq-title" className="border-t-2 border-line py-20 sm:py-24">
      <div className={`${containerClass} grid gap-12 lg:grid-cols-[0.8fr_1.2fr]`}>
        <div>
          <p className={eyebrowClass}>FAQ</p>
          <h2
            id="faq-title"
            className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-[2.6rem]"
          >
            Questions, answered
          </h2>
          <p className="mt-4 leading-relaxed text-muted">
            <Link href="/faq" className="font-semibold text-foreground underline underline-offset-4">
              See all questions
            </Link>{" "}
            or{" "}
            <Link href="/contact" className="font-semibold text-foreground underline underline-offset-4">
              contact us
            </Link>
            .
          </p>
        </div>

        <FaqList items={generalFaqs} />
      </div>
    </section>
  );
}
