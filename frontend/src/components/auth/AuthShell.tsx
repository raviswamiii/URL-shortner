import type { ReactNode } from "react";
import { containerClass, pageTopSpacingClass } from "@/components/ui/styles";

/*
 * Smaller than `pageTitleClass`: the title sits in the form's narrow column (max-w-md), and at the
 * page-title size "Create your account" would break onto two lines. One step smaller below 360px
 * so it stays on one line on the narrowest phones too.
 */
const authTitleClass =
  "text-[1.75rem] font-bold leading-[1.05] tracking-[-0.04em] min-[360px]:text-[length:clamp(2rem,1.6rem_+_1.6vw,2.75rem)]";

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
    // flex-1 fills the height between navbar and footer; the form is centred in it, so tall screens
    // get equal space above and below instead of one large gap under the form.
    <section className="relative isolate flex flex-1 flex-col justify-center overflow-hidden">
      <div aria-hidden="true" className="grid-pattern pointer-events-none absolute inset-0 -z-10" />
      <div className={`${containerClass} ${pageTopSpacingClass} flex justify-center pb-12 sm:pb-16 lg:pb-20`}>
        <div className="w-full max-w-md animate-rise">
          <h1 className={authTitleClass}>{title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted">{description}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-6 text-sm">{footer}</p>
        </div>
      </div>
    </section>
  );
}
