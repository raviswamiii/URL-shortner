"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { FormStatus } from "@/components/forms/fields";
import { StatusPill } from "@/components/ui/StatusPill";
import { buttonClass, cardClass, eyebrowClass } from "@/components/ui/styles";
import { loginHref } from "@/config/navigation";
import { isSessionExpired } from "@/lib/api";
import {
  getLinkSummary,
  listMyLinks,
  listMyTags,
  type LinkPage,
  type LinkStatusFilter,
  type LinkSummary,
  type ShortenedLink,
} from "@/lib/links";
import { AccountCard } from "./AccountCard";
import { CreateLinkForm } from "./CreateLinkForm";
import { DashboardSidebar, useActiveSection } from "./DashboardNav";
import { DashboardStats } from "./DashboardStats";
import { DashboardTopBar } from "./DashboardTopBar";
import { DeleteLinkDialog } from "./DeleteLinkDialog";
import { ExpiryDefaultsCard } from "./ExpiryDefaultsCard";
import { LinkEditorDialog } from "./LinkEditorDialog";
import { LinkFilters, type LinkFilterValues } from "./LinkFilters";
import { EmptyLinks, LinkListSkeleton } from "./LinkListStates";
import { LinkTable } from "./LinkTable";
import { Pagination } from "./Pagination";

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;
const DEFAULT_FILTERS: LinkFilterValues = { q: "", tag: "", status: "all", sort: "newest" };
const NEW_LINK_URL_ID = "new-link-url";
/** Clears the sticky top bar (and the section chips under it on smaller screens) when jumping to a section. */
const sectionClass = "scroll-mt-36 lg:scroll-mt-24";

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

/**
 * Signed-in dashboard, laid out as an app: a sidebar and top bar around four sections (shorten,
 * overview, links and settings). The overview cards double as the status filter; search sits in
 * the top bar. Filtering, sorting and paging run on the backend.
 */
export function DashboardClient() {
  const router = useRouter();
  const { user, isLoading: authLoading, expireSession, logout } = useAuth();
  const activeSection = useActiveSection();
  const [filters, setFilters] = useState<LinkFilterValues>(DEFAULT_FILTERS);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<ListResult | null>(null);
  const [summary, setSummary] = useState<LinkSummary | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [newLinkId, setNewLinkId] = useState<number | null>(null);
  const [editing, setEditing] = useState<ShortenedLink | null>(null);
  const [deleting, setDeleting] = useState<ShortenedLink | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const userId = user?.id ?? null;
  // Loading is derived: the list is loading until a result for the current request arrives.
  const requestKey = JSON.stringify({ userId, filters, page, reloadKey });
  const isLoading = result?.key !== requestKey;

  const handleSessionExpired = useCallback(() => {
    expireSession();
    router.replace(loginHref);
  }, [expireSession, router]);

  useEffect(() => {
    if (!authLoading && !user) router.replace(loginHref);
  }, [authLoading, user, router]);

  // Search waits for typing to pause before asking the backend.
  useEffect(() => {
    if (search === filters.q) return;
    const timer = window.setTimeout(() => {
      setFilters((current) => ({ ...current, q: search }));
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search, filters.q]);

  useEffect(() => {
    if (userId === null) return;
    let active = true;
    listMyLinks({ ...filters, page, pageSize: PAGE_SIZE })
      .then((data) => {
        if (!active) return;
        // Deleting the last link on the last page leaves it empty: step back to the new last page.
        if (data.items.length === 0 && data.total > 0 && page > 1) {
          setPage(Math.ceil(data.total / PAGE_SIZE));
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
  }, [userId, filters, page, requestKey, handleSessionExpired]);

  // Tags and overview counts change only when links change, not with filters or paging.
  useEffect(() => {
    if (userId === null) return;
    let active = true;
    listMyTags()
      .then((items) => {
        if (active) setTags(items);
      })
      .catch((error: unknown) => {
        if (active && isSessionExpired(error)) handleSessionExpired();
        // Otherwise keep the previous tags: they only feed the filter menu and suggestions, and a
        // backend problem is already reported by the links list, which calls the same server.
      });
    getLinkSummary()
      .then((counts) => {
        if (active) setSummary(counts);
      })
      .catch((error: unknown) => {
        if (active && isSessionExpired(error)) handleSessionExpired();
        // Otherwise keep the previous counts (the cards show a dash before the first load); the
        // links list reports the backend problem.
      });
    return () => {
      active = false;
    };
  }, [userId, reloadKey, handleSessionExpired]);

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

  function handleFiltersChange(changes: Partial<LinkFilterValues>) {
    setFilters((current) => ({ ...current, ...changes }));
    setPage(1);
  }

  function handleSearchSubmit() {
    handleFiltersChange({ q: search });
    document.getElementById("links")?.scrollIntoView({ block: "start" });
  }

  function handleClearFilters() {
    setSearch("");
    setFilters((current) => ({ ...DEFAULT_FILTERS, sort: current.sort }));
    setPage(1);
  }

  function handleCreated(link: ShortenedLink) {
    setNotice(null);
    setNewLinkId(link.id);
    setPage(1);
    refresh();
  }

  function handleSaved(link: ShortenedLink) {
    setEditing(null);
    setNotice(`Saved changes to ${link.short_url}.`);
    refresh();
  }

  function handleDeleted(link: ShortenedLink) {
    setDeleting(null);
    setNotice(`Deleted ${link.short_url}.`);
    refresh();
  }

  function handleStartFirstLink() {
    const input = document.getElementById(NEW_LINK_URL_ID);
    input?.scrollIntoView({ block: "center" });
    input?.focus({ preventScroll: true });
  }

  async function handleLogout() {
    await logout();
    router.push(loginHref);
  }

  if (authLoading || !user) {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <div className={`${cardClass} p-6 shadow-hard`}>
          <p className="text-sm text-muted">{authLoading ? "Checking your session..." : "Redirecting to log in..."}</p>
        </div>
      </div>
    );
  }

  const data = result?.data ?? null;
  const loadError = !isLoading ? (result?.error ?? null) : null;
  const isFiltered = filters.q.trim() !== "" || filters.tag !== "" || filters.status !== "all";

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <DashboardSidebar active={activeSection} />

      <div className="min-w-0">
        <DashboardTopBar
          user={user}
          activeSection={activeSection}
          search={search}
          onSearchChange={setSearch}
          onSearchSubmit={handleSearchSubmit}
          onLogout={handleLogout}
        />

        <div className="space-y-10 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <section
            id="shorten"
            aria-labelledby="shorten-heading"
            className={`${sectionClass} relative isolate overflow-hidden rounded-[2rem] border-2 border-line bg-lavender p-6 shadow-hard sm:p-8 lg:p-10`}
          >
            <div aria-hidden="true" className="grid-pattern pointer-events-none absolute inset-0 -z-10" />
            <p
              aria-hidden="true"
              className="absolute top-7 right-7 hidden rotate-[4deg] rounded-xl border-2 border-line bg-accent px-3.5 py-2 text-right font-display text-sm leading-tight font-extrabold tracking-tight text-accent-contrast uppercase shadow-hard-sm xl:block"
            >
              Short links.
              <br />
              Long reach.
            </p>
            <p className={eyebrowClass}>Shorten any link</p>
            <h2
              id="shorten-heading"
              className="mt-4 max-w-2xl font-display text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl"
            >
              Turn long URLs into links worth sharing
            </h2>
            <div className="mt-6 max-w-4xl">
              <CreateLinkForm
                urlInputId={NEW_LINK_URL_ID}
                defaultExpiryDays={user.default_expiry_days}
                tagSuggestions={tags}
                onCreated={handleCreated}
                onSessionExpired={handleSessionExpired}
              />
            </div>
          </section>

          <section id="overview" aria-labelledby="overview-heading" className={sectionClass}>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <h2 id="overview-heading" className="font-display text-2xl font-bold">
                Overview
              </h2>
              <p className="text-sm text-muted">Pick a card to show those links below.</p>
            </div>
            <DashboardStats summary={summary} current={filters.status} onSelect={(status) => handleFiltersChange({ status })} />
          </section>

          <section
            id="links"
            aria-labelledby="links-heading"
            className={`${sectionClass} ${cardClass} @container overflow-hidden shadow-hard`}
          >
            <div className="flex flex-col gap-4 border-b-2 border-line p-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 id="links-heading" className="font-display text-2xl font-bold">
                    Your short links
                  </h2>
                  {data ? (
                    <StatusPill tone="neutral">{data.total === 1 ? "1 link" : `${data.total} links`}</StatusPill>
                  ) : null}
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                  <span className="wrap-anywhere">{describeFilters(filters)}</span>
                  {isFiltered ? (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="font-semibold text-foreground underline decoration-2 underline-offset-4 hover:decoration-accent"
                    >
                      Clear filters
                    </button>
                  ) : null}
                </p>
              </div>
              <LinkFilters values={filters} tags={tags} onChange={handleFiltersChange} />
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
              <EmptyLinks filtered={isFiltered} onClearFilters={handleClearFilters} onStart={handleStartFirstLink} />
            ) : (
              <LinkTable
                links={data.items}
                newLinkId={newLinkId}
                busy={isLoading}
                onEdit={setEditing}
                onDelete={setDeleting}
              />
            )}

            {data && data.total > PAGE_SIZE ? (
              <div className="border-t-2 border-line px-5 py-4">
                <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
              </div>
            ) : null}
          </section>

          <section id="settings" aria-labelledby="settings-heading" className={sectionClass}>
            <h2 id="settings-heading" className="mb-4 font-display text-2xl font-bold">
              Settings
            </h2>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2 md:items-start">
              <ExpiryDefaultsCard onSessionExpired={handleSessionExpired} />
              <AccountCard user={user} onLogout={handleLogout} />
            </div>
          </section>
        </div>
      </div>

      <LinkEditorDialog
        link={editing}
        tagSuggestions={tags}
        onClose={() => setEditing(null)}
        onSaved={handleSaved}
        onSessionExpired={handleSessionExpired}
      />
      <DeleteLinkDialog
        link={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={handleDeleted}
        onSessionExpired={handleSessionExpired}
      />
    </div>
  );
}
