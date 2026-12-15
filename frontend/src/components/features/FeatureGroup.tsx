import type { ReactNode } from "react";
import type { IconItem } from "@/components/shared/IconCardGrid";
import { SectionHeading } from "@/components/shared/SectionHeading";
import {
  containerClass,
  panelClass,
  panelPaddingClass,
  sectionSpacingClass,
  tintClasses,
} from "@/components/ui/styles";

type FeatureGroupProps = {
  /** Section id, used by the in-page nav (#id). */
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  items: IconItem[];
  /** Example panel shown beside the list. */
  visual: ReactNode;
  /** Sits on a lavender panel, used on every other group to separate them. */
  tinted?: boolean;
  /** Put the visual on the left on wide screens. */
  reversed?: boolean;
  /** Optional link under the feature list, such as "Read the API docs". */
  action?: ReactNode;
};

/** One group of related features on the Features page: heading, feature list and an example panel. */
export function FeatureGroup({
  id,
  eyebrow,
  title,
  description,
  items,
  visual,
  tinted = false,
  reversed = false,
  action,
}: FeatureGroupProps) {
  const headingId = `${id}-title`;

  return (
    <section id={id} aria-labelledby={headingId} className={`scroll-mt-20 ${sectionSpacingClass}`}>
      <div className={containerClass}>
        <div
          className={`grid items-center gap-10 lg:grid-cols-2 lg:gap-16 ${
            tinted ? `${panelClass} ${panelPaddingClass}` : ""
          }`}
        >
          <div>
            <SectionHeading id={headingId} eyebrow={eyebrow} title={title} description={description} />
            <ul className="mt-8 space-y-6">
              {items.map((item, index) => (
                <li key={item.title} className="flex gap-4">
                  <span
                    className={`inline-flex size-12 shrink-0 items-center justify-center rounded-2xl border-2 border-line ${
                      tinted ? "bg-surface" : tintClasses[index % tintClasses.length]
                    }`}
                  >
                    <item.Icon />
                  </span>
                  <div>
                    <h3 className="font-bold">{item.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            {action ? <div className="mt-8">{action}</div> : null}
          </div>

          <div className={`min-w-0 ${reversed ? "lg:order-first" : ""}`}>{visual}</div>
        </div>
      </div>
    </section>
  );
}
