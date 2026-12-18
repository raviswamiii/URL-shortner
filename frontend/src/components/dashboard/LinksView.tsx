"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FormStatus } from "@/components/forms/fields";
import { StatusPill } from "@/components/ui/StatusPill";
import { buttonClass, cardClass } from "@/components/ui/styles";
import { isSessionExpired } from "@/lib/api";
import { linkListSearch, parseLinkListSearch } from "@/lib/linkListParams";
import { listMyLinks, type LinkPage, type LinkStatusFilter } from "@/lib/links";
import { useDashboard } from "./DashboardContext";
import { LinkFilters, type LinkFilterValues } from "./LinkFilters";
import { EmptyLinks, LinkListSkeleton } from "./LinkListStates";
import { LinkList } from "./LinkList";
import { Pagination } from "./Pagination";

const PAGE_SIZE = 20;

const STATUS_LABELS: Record<LinkStatusFilter, string> = {
  all: "All links",
  active: "Active links",
  expiring: "Links expiring within 7 days",
  expired: "Expired links",
};

/** The list response for one request, tagged with the request it answers. */
type ListResult = { key: string; data: LinkPage | null; error: string | null };

/** "Active links · tagged #q4 · matching “docs”", describing what the table shows. */
function describeFilters(filters: LinkFilterValues): string {
  const parts = [STATUS_LABELS[filters.status]];
  if (filters.tag) parts.push(`tagged #${filters.tag}`);
  if (filters.q.trim()) parts.push(`matching “${filters.q.trim()}”`);
  return parts.join(" · ");
}

/** Links page: every saved link in a table, with status, tag and sort menus and paging. */
export function LinksView() {
  const router = useRouter();
  const {
    user,
    tags,
    filters,
    updateFilters,
    clearFilters,
    reloadKey,
    refresh,
    newLinkId,
    notice,
    editLink,
    deleteLink,
    handleSessionExpired,
  } = useDashboard();
  // The page number belongs to one set of filters; new filters start again on page 1.
  const filtersKey = JSON.stringify(filters);
  // A reload or a shared address keeps its page; the filters come from the address too.
  const [paging, setPaging] = useState(() => ({
    filtersKey,
    page: typeof window === "undefined" ? 1 : parseLinkListSearch(window.location.search).page,
  }));
  const page = paging.filtersKey === filtersKey ? paging.page : 1;
  const [result, setResult] = useState<ListResult | null>(null);

  // Loading is derived: the list is loading until a result for the current request arrives.
  const requestKey = JSON.stringify({ userId: user.id, filtersKey, page, reloadKey });
  const isLoading = result?.key !== requestKey;

  // Mirror the filters and page in the address bar. Replacing (not pushing) keeps Back for
  // leaving the page rather than stepping through every filter change.
  useEffect(() => {
    const next = linkListSearch(filters, page);
    if (window.location.search !== next) {
      window.history.replaceState(null, "", `${window.location.pathname}${next}`);
    }
  }, [filters, page]);

  function setPage(next: number) {
    setPaging({ filtersKey, page: next });
  }

  useEffect(() => {
    let active = true;
    listMyLinks({ ...filters, page, pageSize: PAGE_SIZE })
      .then((data) => {
        if (!active) return;
        // Deleting the last link on the last page leaves it empty: step back to the new last page.
        if (data.items.length === 0 && data.total > 0 && page > 1) {
          setPaging({ filtersKey, page: Math.ceil(data.total / PAGE_SIZE) });
          return;
        }
        setResult({ key: requestKey, data, error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isSessionExpired(error)) {
          handleSessionExpired();
          return;
        }
        const message = error instanceof Error ? error.message : "Couldn't load your saved links right now.";
        setResult({ key: requestKey, data: null, error: message });
      });
    return () => {
      active = false;
    };
  }, [filters, filtersKey, page, requestKey, handleSessionExpired]);

  const data = result?.data ?? null;
  const loadError = !isLoading ? (result?.error ?? null) : null;
  const isFiltered = filters.q.trim() !== "" || filters.tag !== "" || filters.status !== "all";

  return (
    <section aria-labelledby="links-heading" className={`${cardClass} @container overflow-hidden shadow-hard`}>
      <div className="flex flex-col gap-4 border-b-2 border-line p-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="links-heading" className="font-display text-2xl font-bold">
              Your short links
            </h2>
            {data ? <StatusPill tone="neutral">{data.total === 1 ? "1 link" : `${data.total} links`}</StatusPill> : null}
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className="wrap-anywhere">{describeFilters(filters)}</span>
            {isFiltered ? (
              <button
                type="button"
                onClick={clearFilters}
                className="font-semibold text-foreground underline decoration-2 underline-offset-4 hover:decoration-accent"
              >
                Clear filters
              </button>
            ) : null}
          </p>
        </div>
        <LinkFilters values={filters} tags={tags} onChange={updateFilters} />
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
      ) : !data ? (
        <LinkListSkeleton />
      ) : data.items.length === 0 ? (
        <EmptyLinks filtered={isFiltered} onClearFilters={clearFilters} onStart={() => router.push("/dashboard")} />
      ) : (
        <LinkList links={data.items} newLinkId={newLinkId} busy={isLoading} onEdit={editLink} onDelete={deleteLink} />
      )}

      {data && data.total > PAGE_SIZE ? (
        <div className="border-t-2 border-line px-5 py-4">
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
        </div>
      ) : null}
    </section>
  );
}
