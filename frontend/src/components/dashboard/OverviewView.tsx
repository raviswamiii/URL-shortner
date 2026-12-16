"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FormStatus } from "@/components/forms/fields";
import { ArrowRightIcon } from "@/components/ui/icons";
import { buttonClass, cardClass } from "@/components/ui/styles";
import { isSessionExpired } from "@/lib/api";
import { listMyLinks, type LinkStatusFilter, type ShortenedLink } from "@/lib/links";
import { DEFAULT_FILTERS, useDashboard } from "./DashboardContext";
import { DashboardStats } from "./DashboardStats";
import { EmptyLinks, LinkListSkeleton } from "./LinkListStates";
import { LinkTable } from "./LinkTable";

const RECENT_COUNT = 5;

type RecentResult = { reloadKey: number; links: ShortenedLink[] | null; error: string | null };

/** Overview page: link counts by status, and the most recently created links. */
export function OverviewView() {
  const router = useRouter();
  const {
    summary,
    reloadKey,
    refresh,
    updateFilters,
    clearFilters,
    newLinkId,
    notice,
    editLink,
    deleteLink,
    handleSessionExpired,
  } = useDashboard();
  const [recent, setRecent] = useState<RecentResult | null>(null);
  const isLoading = recent?.reloadKey !== reloadKey;

  useEffect(() => {
    let active = true;
    listMyLinks({ ...DEFAULT_FILTERS, page: 1, pageSize: RECENT_COUNT })
      .then((data) => {
        if (active) setRecent({ reloadKey, links: data.items, error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isSessionExpired(error)) {
          handleSessionExpired();
          return;
        }
        const message = error instanceof Error ? error.message : "Couldn't load your recent links right now.";
        setRecent({ reloadKey, links: null, error: message });
      });
    return () => {
      active = false;
    };
  }, [reloadKey, handleSessionExpired]);

  // A card opens the links page showing only its status, with no other filters left over.
  function showStatus(status: LinkStatusFilter) {
    clearFilters();
    updateFilters({ status });
  }

  const links = recent?.links ?? null;
  const loadError = !isLoading ? (recent?.error ?? null) : null;

  return (
    <div className="space-y-8">
      <section aria-labelledby="counts-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <h2 id="counts-heading" className="font-display text-2xl font-bold">
            Your links at a glance
          </h2>
          <p className="text-sm text-muted">Open a card to see those links.</p>
        </div>
        <DashboardStats summary={summary} onSelect={showStatus} />
      </section>

      <section aria-labelledby="recent-heading" className={`${cardClass} @container overflow-hidden shadow-hard`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line p-5">
          <h2 id="recent-heading" className="font-display text-2xl font-bold">
            Recent links
          </h2>
          <Link href="/dashboard/links" onClick={clearFilters} className={buttonClass("secondary", "sm")}>
            View all links
            <ArrowRightIcon width={16} height={16} />
          </Link>
        </div>

        {notice ? (
          <div className="border-b-2 border-line-soft px-5 py-3">
            <FormStatus message={notice} />
          </div>
        ) : null}

        {loadError ? (
          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p role="status" className="text-sm text-foreground">
              {loadError}
            </p>
            <button type="button" onClick={refresh} className={buttonClass("secondary", "sm")}>
              Try again
            </button>
          </div>
        ) : !links ? (
          <LinkListSkeleton />
        ) : links.length === 0 ? (
          <EmptyLinks filtered={false} onClearFilters={clearFilters} onStart={() => router.push("/dashboard")} />
        ) : (
          <LinkTable links={links} newLinkId={newLinkId} busy={isLoading} onEdit={editLink} onDelete={deleteLink} />
        )}
      </section>
    </div>
  );
}
