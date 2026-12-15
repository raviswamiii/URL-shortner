import Link from "next/link";
import { siteConfig } from "@/config/site";
import { ChevronDownIcon } from "@/components/ui/icons";
import { containerClass, eyebrowClass } from "@/components/ui/styles";

const faqs = [
  {
    question: "What is a short link?",
    answer: `A short link is a compact web address, like ${siteConfig.name.toLowerCase()}/launch, that sends visitors to a longer URL. It is easier to share and fits anywhere.`,
  },
  {
    question: "Can I choose what my short link says?",
    answer: "Yes. Keep the generated code or set a custom back-half, as long as it isn't already taken.",
  },
  {
    question: "Can I use my own domain?",
    answer: "Yes. Add a domain you own, create one DNS record, and your links can use it.",
  },
  {
    question: "What do the analytics show?",
    answer: "Clicks, unique visitors, trends over time, referrers, countries and devices for each link.",
  },
  {
    question: "Do my links expire?",
    answer: "Only if you set an expiry date. Links without one keep working.",
  },
];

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
            Something else on your mind? Browse the{" "}
            <Link href="/resources" className="font-semibold text-foreground underline underline-offset-4">
              resources
            </Link>
            .
          </p>
        </div>

        <div className="space-y-3">
          {faqs.map((faq) => (
            <details
              key={faq.question}
              className="group rounded-2xl border-2 border-line bg-surface transition-shadow open:shadow-hard"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-display text-base font-semibold [&::-webkit-details-marker]:hidden">
                {faq.question}
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border-2 border-line transition-colors group-open:bg-accent group-open:text-accent-contrast">
                  <ChevronDownIcon
                    width={16}
                    height={16}
                    className="transition-transform group-open:rotate-180"
                  />
                </span>
              </summary>
              <p className="px-5 pb-5 leading-relaxed text-muted">{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
