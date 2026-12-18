"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { loginHref } from "@/config/navigation";
import { isSessionExpired } from "@/lib/api";
import type { AuthUser } from "@/lib/auth";
import { DEFAULT_LINK_FILTERS, parseLinkListSearch } from "@/lib/linkListParams";
import { getLinkSummary, listMyTags, type LinkSummary, type ShortenedLink } from "@/lib/links";
import { DeleteLinkDialog } from "./DeleteLinkDialog";
import { LinkEditorDialog } from "./LinkEditorDialog";
import type { LinkFilterValues } from "./LinkFilters";

const SEARCH_DELAY_MS = 300;
const LINKS_PATH = "/dashboard/links";
export const DEFAULT_FILTERS: LinkFilterValues = DEFAULT_LINK_FILTERS;

/**
 * The filters in the address bar when the dashboard opens on the Links page, so a reload or a
 * shared link shows the same list. `LinksView` keeps the address up to date.
 */
function initialFilters(): LinkFilterValues {
  if (typeof window === "undefined" || window.location.pathname !== LINKS_PATH) return DEFAULT_FILTERS;
  return parseLinkListSearch(window.location.search).filters;
}

type DashboardContextValue = {
  user: AuthUser;
  /** Overview counts; null before the first load or when it failed. */
  summary: LinkSummary | null;
  /** The user's tags, for the tag menu and suggestions. */
  tags: string[];
  /** Changes whenever links change; pages that list links reload when it does. */
  reloadKey: number;
  refresh: () => void;
  /** Links page filters. Kept here so the overview cards and the top bar search can set them. */
  filters: LinkFilterValues;
  updateFilters: (changes: Partial<LinkFilterValues>) => void;
  clearFilters: () => void;
  /** Top bar search text; it reaches `filters.q` once typing pauses. */
  search: string;
  setSearch: (value: string) => void;
  /** A link created a moment ago, highlighted in lists. */
  newLinkId: number | null;
  linkCreated: (link: ShortenedLink) => void;
  /** Result of the last edit or delete, shown on the page where it happened. */
  notice: string | null;
  editLink: (link: ShortenedLink) => void;
  deleteLink: (link: ShortenedLink) => void;
  handleSessionExpired: () => void;
  logout: () => Promise<void>;
};

const DashboardContext = createContext<DashboardContextValue | null>(null);

/** Dashboard state shared by every dashboard page. Only use inside `DashboardProvider`. */
export function useDashboard(): DashboardContextValue {
  const value = useContext(DashboardContext);
  if (!value) throw new Error("useDashboard must be used inside DashboardProvider.");
  return value;
}

/**
 * Wraps the dashboard pages: sends signed-out visitors to log in, loads the overview counts and
 * tags, holds the links filters and search, and owns the edit and delete dialogs.
 */
export function DashboardProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading: authLoading, expireSession, logout: endSession } = useAuth();
  const [summary, setSummary] = useState<LinkSummary | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [filters, setFilters] = useState<LinkFilterValues>(initialFilters);
  const [search, setSearch] = useState(filters.q);
  const [newLinkId, setNewLinkId] = useState<number | null>(null);
  const [editing, setEditing] = useState<ShortenedLink | null>(null);
  const [deleting, setDeleting] = useState<ShortenedLink | null>(null);
  // The page a notice belongs to, so it doesn't follow the user to other pages.
  const [notice, setNotice] = useState<{ path: string; message: string } | null>(null);

  const userId = user?.id ?? null;

  const handleSessionExpired = useCallback(() => {
    expireSession();
    router.replace(loginHref);
  }, [expireSession, router]);

  useEffect(() => {
    if (!authLoading && !user) router.replace(loginHref);
  }, [authLoading, user, router]);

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
        // Otherwise keep the previous tags: they only feed menus and suggestions, and the links
        // list reports a backend problem, which calls the same server.
      });
    getLinkSummary()
      .then((counts) => {
        if (active) setSummary(counts);
      })
      .catch((error: unknown) => {
        if (active && isSessionExpired(error)) handleSessionExpired();
        // Otherwise keep the previous counts (cards show a dash before the first load).
      });
    return () => {
      active = false;
    };
  }, [userId, reloadKey, handleSessionExpired]);

  // Search waits for typing to pause before it changes the filter.
  useEffect(() => {
    if (search === filters.q) return;
    const timer = window.setTimeout(() => setFilters((current) => ({ ...current, q: search })), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search, filters.q]);

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

  const updateFilters = useCallback((changes: Partial<LinkFilterValues>) => {
    setFilters((current) => ({ ...current, ...changes }));
  }, []);

  const clearFilters = useCallback(() => {
    setSearch("");
    setFilters((current) => ({ ...DEFAULT_FILTERS, sort: current.sort }));
  }, []);

  const linkCreated = useCallback(
    (link: ShortenedLink) => {
      setNewLinkId(link.id);
      refresh();
    },
    [refresh],
  );

  async function logout() {
    await endSession();
    router.push(loginHref);
  }

  if (authLoading || !user) {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <div className="rounded-3xl border-2 border-line bg-surface p-6 shadow-hard">
          <p className="text-sm text-muted">{authLoading ? "Checking your session..." : "Redirecting to log in..."}</p>
        </div>
      </div>
    );
  }

  const value: DashboardContextValue = {
    user,
    summary,
    tags,
    reloadKey,
    refresh,
    filters,
    updateFilters,
    clearFilters,
    search,
    setSearch,
    newLinkId,
    linkCreated,
    notice: notice?.path === pathname ? notice.message : null,
    editLink: setEditing,
    deleteLink: setDeleting,
    handleSessionExpired,
    logout,
  };

  return (
    <DashboardContext value={value}>
      {children}
      <LinkEditorDialog
        link={editing}
        tagSuggestions={tags}
        onClose={() => setEditing(null)}
        onSaved={(link) => {
          setEditing(null);
          setNotice({ path: pathname, message: `Saved changes to ${link.short_url}.` });
          refresh();
        }}
        onSessionExpired={handleSessionExpired}
      />
      <DeleteLinkDialog
        link={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={(link) => {
          setDeleting(null);
          setNotice({ path: pathname, message: `Deleted ${link.short_url}.` });
          refresh();
        }}
        onSessionExpired={handleSessionExpired}
      />
    </DashboardContext>
  );
}
