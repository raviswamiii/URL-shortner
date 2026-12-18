import type { LinkListQuery, LinkSort, LinkStatusFilter } from "@/lib/links";

/** The Links page's filters: search text, tag, status and sort. */
export type LinkListFilters = Pick<LinkListQuery, "q" | "tag" | "status" | "sort">;

export const DEFAULT_LINK_FILTERS: LinkListFilters = { q: "", tag: "", status: "all", sort: "newest" };

const STATUSES: readonly LinkStatusFilter[] = ["all", "active", "expiring", "expired"];
const SORTS: readonly LinkSort[] = ["newest", "oldest", "alias", "expiring"];
// The backend's limits for the list query (list_my_links in backend/app/routes.py). Values past
// them are dropped here, so an edited address opens the list instead of an error.
const MAX_QUERY_LENGTH = 200;
const MAX_TAG_LENGTH = 64;
const MAX_PAGE = 10_000;

function isOneOf<T extends string>(values: readonly T[], value: string | null): value is T {
  return value !== null && (values as readonly string[]).includes(value);
}

/**
 * Reads the Links page's filters and page from an address bar query such as
 * `?q=docs&status=active&page=2`. Missing or invalid values fall back to the defaults.
 */
export function parseLinkListSearch(search: string): { filters: LinkListFilters; page: number } {
  const params = new URLSearchParams(search);
  const q = params.get("q") ?? "";
  const tag = params.get("tag") ?? "";
  const status = params.get("status");
  const sort = params.get("sort");
  const page = Number(params.get("page"));
  return {
    filters: {
      q: q.length <= MAX_QUERY_LENGTH ? q : DEFAULT_LINK_FILTERS.q,
      tag: tag.length <= MAX_TAG_LENGTH ? tag : DEFAULT_LINK_FILTERS.tag,
      status: isOneOf(STATUSES, status) ? status : DEFAULT_LINK_FILTERS.status,
      sort: isOneOf(SORTS, sort) ? sort : DEFAULT_LINK_FILTERS.sort,
    },
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
  };
}

/** The address bar query for the given filters and page; defaults are left out, so no filters gives "". */
export function linkListSearch(filters: LinkListFilters, page: number): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.tag) params.set("tag", filters.tag);
  if (filters.status !== DEFAULT_LINK_FILTERS.status) params.set("status", filters.status);
  if (filters.sort !== DEFAULT_LINK_FILTERS.sort) params.set("sort", filters.sort);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `?${query}` : "";
}
