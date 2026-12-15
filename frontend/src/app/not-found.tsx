import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass, containerClass, pageTopSpacingClass } from "@/components/ui/styles";

/*
 * Same full-height highlighter mark as `highlightClass`, with offsets tuned for large digits: in
 * Outfit the inline box is 1.26em tall with the digits between 0.28em and the baseline at 1em,
 * so the mark starts just above the digits and stops just under the baseline.
 */
const numeralMarkClass =
  "relative after:absolute after:inset-x-[-0.04em] after:top-[0.2em] after:bottom-[0.14em] after:-z-10 after:rounded-2xl after:bg-accent dark:text-accent-contrast";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

/**
 * Shown for any address that doesn't match a page. Rendered inside the root layout, so the navbar
 * and footer stay. The block fills the height between them and is centred, with a large "404".
 */
export default function NotFound() {
  return (
    <section
      aria-labelledby="not-found-title"
      className="relative isolate flex flex-1 flex-col justify-center overflow-hidden"
    >
      <div aria-hidden="true" className="grid-pattern pointer-events-none absolute inset-0 -z-10" />
      <div
        className={`${containerClass} ${pageTopSpacingClass} flex animate-rise flex-col items-center pb-12 text-center sm:pb-16 lg:pb-20`}
      >
        <p className="font-display text-[length:clamp(6rem,3.5rem_+_10vw,12rem)] font-bold leading-none tracking-[-0.06em] short:text-[5rem]">
          <span className={numeralMarkClass}>404</span>
        </p>
        <h1 id="not-found-title" className="mt-8 text-balance text-2xl font-bold tracking-[-0.02em] sm:text-3xl">
          This page doesn&apos;t exist
        </h1>
        <p className="mt-4 max-w-md text-balance text-base leading-relaxed text-muted sm:text-lg">
          The link may be mistyped, moved or expired.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Link href="/" className={buttonClass("primary")}>
            Go to the home page
          </Link>
          <Link href="/contact" className={buttonClass("secondary")}>
            Contact us
          </Link>
        </div>
      </div>
    </section>
  );
}
