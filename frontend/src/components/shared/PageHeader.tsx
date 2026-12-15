import type { ReactNode } from "react";
import { containerClass, dotGridClass, eyebrowClass } from "@/components/ui/styles";

type PageHeaderProps = {
  eyebrow: string;
  title: ReactNode;
  description: string;
  /** Optional content under the description, such as an in-page section nav. */
  children?: ReactNode;
};

/** Lavender header band at the top of every page except home. Holds the page's only h1. */
export function PageHeader({ eyebrow, title, description, children }: PageHeaderProps) {
  return (
    <header className="relative isolate overflow-hidden border-b-2 border-line bg-lavender">
      <div aria-hidden="true" className={dotGridClass} />
      <div className={`${containerClass} py-14 sm:py-20`}>
        <p className={eyebrowClass}>{eyebrow}</p>
        <h1 className="mt-5 max-w-3xl text-[2.4rem] font-extrabold leading-[1.06] tracking-[-0.03em] sm:text-[3.4rem]">
          {title}
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">{description}</p>
        {children ? <div className="mt-8">{children}</div> : null}
      </div>
    </header>
  );
}
