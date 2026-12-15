import type { ReactNode } from "react";
import { containerClass, pageTitleClass, pageTopSpacingClass } from "@/components/ui/styles";

type AuthShellProps = {
  title: string;
  description: string;
  /** The form card. */
  children: ReactNode;
  /** Line under the form, e.g. a link to the other auth page. */
  footer: ReactNode;
};

/** Centered layout shared by the Log in and Sign up pages, on the same faint grid as page headers. */
export function AuthShell({ title, description, children, footer }: AuthShellProps) {
  return (
    <section className="relative isolate overflow-hidden">
      <div aria-hidden="true" className="grid-pattern pointer-events-none absolute inset-0 -z-10" />
      <div className={`${containerClass} ${pageTopSpacingClass} flex justify-center pb-20 sm:pb-24`}>
        <div className="w-full max-w-md animate-rise">
          <h1 className={pageTitleClass}>{title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted">{description}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-6 text-sm">{footer}</p>
        </div>
      </div>
    </section>
  );
}
