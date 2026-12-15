"use client"; // Error boundaries must be Client Components.

import Link from "next/link";
import { useEffect } from "react";
import { PageHeader } from "@/components/shared/PageHeader";
import { buttonClass } from "@/components/ui/styles";

/**
 * Shown when a page fails to render. The navbar and footer stay, so visitors can move on.
 * In this Next.js version the recovery function is called `retry` (older versions used `reset`).
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    // No error-reporting service exists yet (planned for Phase 10); keep the details in the browser console.
    console.error(error);
  }, [error]);

  return (
    <div className="pb-16 sm:pb-20 lg:pb-24">
      <PageHeader
        eyebrow="Something went wrong"
        title="This page didn't load"
        description="An unexpected error stopped this page from loading. Try again, or go back to the home page."
      >
        <div className="flex flex-wrap gap-4">
          <button type="button" onClick={() => retry()} className={buttonClass("primary")}>
            Try again
          </button>
          <Link href="/" className={buttonClass("secondary")}>
            Go to the home page
          </Link>
        </div>
      </PageHeader>
    </div>
  );
}
