import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <section className="relative isolate grid min-h-dvh place-items-center overflow-hidden px-5 text-center">
      <div aria-hidden="true" className="grid-pattern pointer-events-none absolute inset-0 -z-10" />
      <div className="animate-rise">
        <p className="font-display text-7xl font-bold tracking-[-0.06em]">404</p>
        <h1 className="mt-6 text-2xl font-bold tracking-[-0.02em]">This page doesn&apos;t exist</h1>
        <p className="mt-3 text-muted">Check the address, or go back to the overview.</p>
        <Link href="/" className={`${buttonClass("primary")} mt-8`}>
          Go to the overview
        </Link>
      </div>
    </section>
  );
}
