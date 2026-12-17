import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Logo } from "@/components/ui/Logo";

type AuthShellProps = {
  title: string;
  description: string;
  children: ReactNode;
};

/** Centered layout for the log in and change password pages, on the same faint grid as the customer site. */
export function AuthShell({ title, description, children }: AuthShellProps) {
  return (
    <section className="relative isolate flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden="true" className="grid-pattern pointer-events-none absolute inset-0 -z-10" />
      <header className="flex items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <ThemeToggle />
      </header>
      <div className="flex flex-1 items-center justify-center px-5 pb-16 sm:px-8">
        <div className="w-full max-w-md animate-rise">
          <h1 className="text-[length:clamp(2rem,1.6rem_+_1.6vw,2.75rem)] font-bold leading-[1.05] tracking-[-0.04em]">
            {title}
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted">{description}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </section>
  );
}
