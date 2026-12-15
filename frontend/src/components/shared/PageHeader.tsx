import type { ReactNode } from "react";
import { containerClass, eyebrowClass, pageTitleClass, pageTopSpacingClass } from "@/components/ui/styles";

type PageHeaderProps = {
  eyebrow: string;
  title: ReactNode;
  description: string;
  /** Optional content under the description, such as an in-page section nav. */
  children?: ReactNode;
};

/** Header at the top of every page except home: faint grid backdrop, eyebrow, the page's only h1 and a lead. */
export function PageHeader({ eyebrow, title, description, children }: PageHeaderProps) {
  return (
    <header className="relative isolate overflow-hidden">
      <div aria-hidden="true" className="grid-pattern pointer-events-none absolute inset-0 -z-10" />
      <div className={`${containerClass} ${pageTopSpacingClass} animate-rise pb-8 sm:pb-10`}>
        <p className={eyebrowClass}>{eyebrow}</p>
        <h1 className={`mt-6 max-w-4xl ${pageTitleClass}`}>{title}</h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">{description}</p>
        {children ? <div className="mt-8">{children}</div> : null}
      </div>
    </header>
  );
}
