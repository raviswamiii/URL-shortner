import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/PageHeader";
import { buttonClass, highlightClass } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

/** Shown for any address that doesn't match a page. Rendered inside the root layout, so the navbar and footer stay. */
export default function NotFound() {
  return (
    <div className="pb-16 sm:pb-20 lg:pb-24">
      <PageHeader
        eyebrow="Error 404"
        title={
          <>
            This page <span className={highlightClass}>doesn&apos;t exist</span>
          </>
        }
        description="The address may be mistyped, or the page may have moved. If you followed a short link, it may have expired or been removed by its owner."
      >
        <div className="flex flex-wrap gap-4">
          <Link href="/" className={buttonClass("primary")}>
            Go to the home page
          </Link>
          <Link href="/contact" className={buttonClass("secondary")}>
            Contact us
          </Link>
        </div>
      </PageHeader>
    </div>
  );
}
