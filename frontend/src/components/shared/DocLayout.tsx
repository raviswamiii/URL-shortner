import type { ReactNode } from "react";
import { containerClass, eyebrowClass, sectionSpacingClass } from "@/components/ui/styles";

export type DocSection = {
  /** Anchor id, used by the "On this page" list. */
  id: string;
  title: string;
  content: ReactNode;
};

type DocLayoutProps = {
  sections: DocSection[];
  /** Accessible name for the section list, e.g. "Privacy policy sections". */
  navLabel: string;
  /** Optional content above the first section, such as a notice. */
  intro?: ReactNode;
};

/** Typography for long-form text: links, bold text and bullet lists inside each section. */
const proseClass =
  "mt-4 space-y-4 leading-relaxed text-muted [&_a]:font-semibold [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5";

/**
 * Two-column layout for long documents (legal pages, API docs, FAQ):
 * a sticky "On this page" list beside the sections on wide screens, stacked on small ones.
 */
export function DocLayout({ sections, navLabel, intro }: DocLayoutProps) {
  return (
    <div className={`${containerClass} grid gap-10 ${sectionSpacingClass} lg:grid-cols-[14rem_1fr] lg:gap-14`}>
      <nav aria-label={navLabel} className="lg:sticky lg:top-24 lg:self-start">
        <p className={eyebrowClass}>On this page</p>
        <ol className="mt-5 border-l-2 border-line-soft text-sm">
          {sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="-ml-0.5 block border-l-2 border-transparent py-1.5 pl-4 font-medium text-muted transition-colors hover:border-accent hover:text-foreground"
              >
                {section.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="min-w-0 max-w-3xl">
        {intro}
        {sections.map((section) => (
          <section
            key={section.id}
            id={section.id}
            aria-labelledby={`${section.id}-title`}
            className="scroll-mt-24 border-t border-line-soft py-10 first-of-type:border-t-0 first-of-type:pt-0"
          >
            <h2 id={`${section.id}-title`} className="text-2xl font-bold tracking-[-0.02em] sm:text-[1.75rem]">
              {section.title}
            </h2>
            <div className={proseClass}>{section.content}</div>
          </section>
        ))}
      </div>
    </div>
  );
}
