import type { ReactNode } from "react";
import { containerClass, dotGridClass } from "@/components/ui/styles";

type AuthShellProps = {
  title: string;
  description: string;
  /** The form card. */
  children: ReactNode;
  /** Line under the form, e.g. a link to the other auth page. */
  footer: ReactNode;
};

/** Centered layout shared by the Log in and Sign up pages. */
export function AuthShell({ title, description, children, footer }: AuthShellProps) {
  return (
    <section className="relative isolate overflow-hidden border-b-2 border-line bg-lavender">
      <div aria-hidden="true" className={dotGridClass} />
      <div className={`${containerClass} flex justify-center py-14 sm:py-20`}>
        <div className="w-full max-w-md">
          <h1 className="text-[2.4rem] font-extrabold leading-tight tracking-[-0.03em]">{title}</h1>
          <p className="mt-3 text-lg leading-relaxed text-muted">{description}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-6 text-sm">{footer}</p>
        </div>
      </div>
    </section>
  );
}
