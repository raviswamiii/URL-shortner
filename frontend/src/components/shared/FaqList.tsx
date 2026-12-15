import type { Faq } from "@/content/faqs";
import { ChevronDownIcon } from "@/components/ui/icons";

/** Expandable question cards built on <details>, so they work without JavaScript. */
export function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="space-y-3">
      {items.map((faq) => (
        <details
          key={faq.question}
          className="group rounded-2xl border-2 border-line bg-surface transition-shadow open:shadow-hard"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-display text-base font-semibold text-foreground [&::-webkit-details-marker]:hidden">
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
  );
}
