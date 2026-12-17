import { apiRequest } from "./api";

/** "disabled": a moderator stopped the link; its owner can delete it but not edit it. */
export type LinkStatus = "active" | "expired" | "disabled" | "deleted";
export type LinkSort = "newest" | "oldest" | "alias" | "expiring";
export type LinkStatusFilter = "all" | "active" | "expiring" | "expired";

export interface ShortenedLink {
  id: number;
  short_code: string;
  short_url: string;
  url: string;
  user_id: number | null;
  /** Branded domain of the link; null for the default domain. */
  domain_id: number | null;
  tags: string[];
  /** ISO date-time, or null when the link never expires. */
  expires_at: string | null;
  status: LinkStatus;
  created_at: string;
  updated_at: string | null;
  /** Total clicks, bots excluded. */
  click_count: number;
}

export interface LinkPage {
  items: ShortenedLink[];
  total: number;
  page: number;
  page_size: number;
}

export interface LinkListQuery {
  q: string;
  tag: string;
  status: LinkStatusFilter;
  sort: LinkSort;
  page: number;
  pageSize: number;
}

export interface AliasAvailability {
  alias: string;
  available: boolean;
  reason: string | null;
}

type CreateLinkOptions = {
  /** Fail with 401 instead of creating an unowned link when the session has expired. */
  requireAccount?: boolean;
  alias?: string;
  tags?: string[];
  /** ISO date-time; null = never expires; leave out to use the account's default expiration. */
  expiresAt?: string | null;
  /** One of the user's verified branded domains; leave out for the default domain. */
  domainId?: number;
};

/** Sends a validated long URL to the FastAPI backend and returns the created short link. */
export async function createShortLink(
  url: string,
  { requireAccount = false, alias, tags, expiresAt, domainId }: CreateLinkOptions = {},
): Promise<ShortenedLink> {
  const path = requireAccount ? "/api/v1/links?require_auth=true" : "/api/v1/links";
  const body: Record<string, unknown> = { url };
  if (alias) body.alias = alias;
  if (tags && tags.length > 0) body.tags = tags;
  if (expiresAt !== undefined) body.expires_at = expiresAt;
  if (domainId !== undefined) body.domain_id = domainId;

  return apiRequest<ShortenedLink>(path, {
    method: "POST",
    body,
    fallbackError: "Couldn't shorten that link right now. Please try again.",
  });
}

/** Loads one page of the signed-in user's links, searched, filtered and sorted on the server. */
export async function listMyLinks(query: LinkListQuery): Promise<LinkPage> {
  const params = new URLSearchParams({
    status: query.status,
    sort: query.sort,
    page: String(query.page),
    page_size: String(query.pageSize),
  });
  if (query.q.trim()) params.set("q", query.q.trim());
  if (query.tag) params.set("tag", query.tag);

  return apiRequest<LinkPage>(`/api/v1/links?${params.toString()}`, {
    fallbackError: "Couldn't load your saved links right now.",
  });
}

export interface LinkSummary {
  total: number;
  active: number;
  expired: number;
  /** Active links that stop working within the next 7 days. */
  expiring_soon: number;
}

/** Counts for the dashboard overview tiles. */
export async function getLinkSummary(): Promise<LinkSummary> {
  return apiRequest<LinkSummary>("/api/v1/links/summary", {
    fallbackError: "Couldn't load your link overview right now.",
  });
}

/** Every tag used on the user's links, alphabetically. */
export async function listMyTags(): Promise<string[]> {
  return apiRequest<string[]>("/api/v1/tags", {
    fallbackError: "Couldn't load your tags right now.",
  });
}

/** Asks whether a custom alias is valid and still free on a domain (default: the default domain). */
export async function checkAliasAvailability(alias: string, domainId?: number): Promise<AliasAvailability> {
  const params = new URLSearchParams({ alias });
  if (domainId !== undefined) params.set("domain_id", String(domainId));
  return apiRequest<AliasAvailability>(`/api/v1/links/availability?${params.toString()}`, {
    fallbackError: "Couldn't check that alias right now.",
  });
}

export type LinkChanges = Partial<{
  url: string;
  alias: string;
  tags: string[];
  /** ISO date-time, or null to remove the expiration. */
  expires_at: string | null;
}>;

/** One owned link; 404 when it isn't the user's or was deleted. */
export async function getLink(id: number): Promise<ShortenedLink> {
  return apiRequest<ShortenedLink>(`/api/v1/links/${id}`, {
    fallbackError: "Couldn't load that link right now.",
  });
}

/** Saves changes to one owned link; only the fields included are changed. */
export async function updateLink(id: number, changes: LinkChanges): Promise<ShortenedLink> {
  return apiRequest<ShortenedLink>(`/api/v1/links/${id}`, {
    method: "PATCH",
    body: changes,
    fallbackError: "Couldn't save your changes right now. Please try again.",
  });
}

/** Deletes one owned link. Its short URL then shows a "deleted" page and the alias stays taken. */
export async function deleteLink(id: number): Promise<void> {
  await apiRequest<null>(`/api/v1/links/${id}`, {
    method: "DELETE",
    fallbackError: "Couldn't delete that link right now. Please try again.",
  });
}
