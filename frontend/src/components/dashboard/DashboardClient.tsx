"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { FormStatus } from "@/components/forms/fields";
import { StatusPill } from "@/components/ui/StatusPill";
import { buttonClass, cardClass, containerClass, sectionBottomClass } from "@/components/ui/styles";
import { loginHref } from "@/config/navigation";
import { isSessionExpired } from "@/lib/api";
import { listMyLinks, listMyTags, type LinkPage, type ShortenedLink } from "@/lib/links";
import { CreateLinkForm } from "./CreateLinkForm";
import { DeleteLinkDialog } from "./DeleteLinkDialog";
import { ExpiryDefaultsCard } from "./ExpiryDefaultsCard";
import { LinkCard } from "./LinkCard";
import { LinkEditorDialog } from "./LinkEditorDialog";
import { LinkFilters, type LinkFilterValues } from "./LinkFilters";
import { Pagination } from "./Pagination";

const PAGE_SIZE = 20;
const DEFAULT_FILTERS: LinkFilterValues = { q: "", tag: "", status: "all", sort: "newest" };

/** The list response for one request, tagged with the request it answers. */
type ListResult = { key: string; data: LinkPage | null; error: string | null };

/**
 * Signed-in dashboard: create links, set the default expiration, and search, filter, edit and
 * delete saved links. Filtering, sorting and paging run on the backend.
 */
export function DashboardClient() {
  const router = useRouter();
  const { user, isLoading: authLoading, expireSession, logout } = useAuth();
  const [filters, setFilters] = useState<LinkFilterValues>(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<ListResult | null>(null);
  const [tags, setTags] = useState<string[]>([]);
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
    return () => {
      active = false;
    };
  }, [userId, reloadKey, handleSessionExpired]);

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

  function handleFiltersChange(changes: Partial<LinkFilterValues>) {
    setFilters((current) => ({ ...current, ...changes }));
    setPage(1);
  }

  function handleClearFilters() {
    setFilters((current) => ({ ...DEFAULT_FILTERS, sort: current.sort }));
    setPage(1);
  }

  function handleCreated() {
    setNotice(null);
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

  async function handleLogout() {
    await logout();
    router.push(loginHref);
  }

  if (authLoading || !user) {
    return (
      <section className={`${containerClass} ${sectionBottomClass} pt-2`}>
        <div className={`${cardClass} p-6 shadow-hard sm:p-8`}>
          <p className="text-sm text-muted">{authLoading ? "Checking your session..." : "Redirecting to log in..."}</p>
        </div>
      </section>
    );
  }

  const data = result?.data ?? null;
  const loadError = !isLoading ? (result?.error ?? null) : null;
  const isFiltered = filters.q.trim() !== "" || filters.tag !== "" || filters.status !== "all";

  return (
    <section className={`${containerClass} ${sectionBottomClass} space-y-8 pt-2`}>
      <div
        className={`${cardClass} flex flex-col gap-4 p-5 shadow-hard sm:flex-row sm:items-center sm:justify-between sm:p-6`}
      >
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Signed in as</p>
          <p className="mt-0.5 font-display text-lg font-bold text-foreground wrap-anywhere">{user.name}</p>
          <p className="text-sm text-muted wrap-anywhere">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className={`${buttonClass("secondary", "sm")} self-start sm:self-auto`}
        >
          Log out
        </button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <div className={`${cardClass} p-5 shadow-hard sm:p-8`}>
          <h2 className="mb-5 font-display text-xl font-bold">Create a short link</h2>
          <CreateLinkForm
            defaultExpiryDays={user.default_expiry_days}
            tagSuggestions={tags}
            onCreated={handleCreated}
            onSessionExpired={handleSessionExpired}
          />
        </div>
        <ExpiryDefaultsCard onSessionExpired={handleSessionExpired} />
      </div>

      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold">Saved links</h2>
          {data ? <StatusPill tone="neutral">{data.total === 1 ? "1 link" : `${data.total} links`}</StatusPill> : null}
        </div>

        <LinkFilters values={filters} tags={tags} onChange={handleFiltersChange} onClear={handleClearFilters} />
        <FormStatus message={notice} />

        {loadError ? (
          <div
            className={`${cardClass} flex flex-col gap-3 p-6 shadow-hard-sm sm:flex-row sm:items-center sm:justify-between`}
          >
            <p role="status" className="text-sm text-foreground">
              {loadError}
            </p>
            <button type="button" onClick={refresh} className={buttonClass("secondary", "sm")}>
              Try again
            </button>
          </div>
        ) : !data ? (
          <div className={`${cardClass} p-6 shadow-hard-sm`}>
            <p className="text-sm text-muted">Loading your saved links...</p>
          </div>
        ) : data.items.length === 0 ? (
          <div className={`${cardClass} p-6 shadow-hard-sm`}>
            <p className="text-sm text-muted">
              {isFiltered
                ? "No links match these filters. Try another search or clear the filters."
                : "No saved links yet. Create one above and it will appear here."}
            </p>
          </div>
        ) : (
          // Earlier results stay on screen, dimmed, while the next page or filter loads.
          <ul aria-busy={isLoading} className={`grid gap-4 transition-opacity ${isLoading ? "opacity-60" : ""}`}>
            {data.items.map((link) => (
              <LinkCard key={link.id} link={link} onEdit={setEditing} onDelete={setDeleting} />
            ))}
          </ul>
        )}

        {data ? <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} /> : null}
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
    </section>
  );
}
