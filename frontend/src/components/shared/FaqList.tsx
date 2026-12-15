import type { Faq } from "@/content/faqs";

/** Expandable question rows built on <details>, so they work without JavaScript. */
export function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="reveal divide-y divide-line-soft border-y border-line-soft">
      {items.map((faq) => (
        <details key={faq.question} className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 font-display text-lg font-semibold text-foreground [&::-webkit-details-marker]:hidden">
            {faq.question}
            {/* Plus sign that turns into a minus when open. */}
            <span
              aria-hidden="true"
              className="relative size-8 shrink-0 rounded-full border-2 border-line bg-surface transition-colors group-open:bg-accent"
            >
              <span className="absolute left-1/2 top-1/2 h-0.5 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground group-open:bg-accent-contrast" />
              <span className="absolute left-1/2 top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground transition-transform group-open:scale-y-0" />
            </span>
          </summary>
          <p className="max-w-2xl pb-6 pr-14 leading-relaxed text-muted">{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}
