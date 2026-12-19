/**
 * Typed calls to the administration API (backend/app/admin/routes.py). Every endpoint checks the
 * caller's role on the server; the panel only hides what the caller can't use.
 */
import { apiRequest } from "./api";
import type { Role } from "./auth";

export type AccountState = "active" | "blocked" | "deleted";
/** A link's own state. */
export type LinkStatus = "active" | "expired" | "disabled" | "deleted";
/** What visitors get: a link also stops when its owner is blocked or deleted. */
export type EffectiveLinkStatus = LinkStatus | "owner_unavailable";

export type UserSort = "newest" | "oldest" | "name" | "email";
export type LinkStatusFilter = "all" | EffectiveLinkStatus;
export type LinkSort = "newest" | "oldest" | "alias";
export type MessageState = "all" | "open" | "handled";
export type AssignableRole = "user" | "admin";

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  state: AccountState;
  blocked_at: string | null;
  deleted_at: string | null;
  created_at: string;
  link_count: number;
}

export interface AdminUserDetail extends AdminUser {
  must_change_password: boolean;
  default_expiry_days: number | null;
  links: { total: number; active: number; expired: number; disabled: number; deleted: number };
}

export interface LinkOwner {
  id: number;
  name: string;
  email: string;
  blocked: boolean;
  deleted: boolean;
}

export interface AdminLink {
  id: number;
  short_code: string;
  short_url: string;
  url: string;
  tags: string[];
  expires_at: string | null;
  status: LinkStatus;
  effective_status: EffectiveLinkStatus;
  disabled_at: string | null;
  deleted_at: string | null;
  created_at: string;
  /** Total clicks, bots excluded. */
  click_count: number;
  /** Null for links made without an account. */
  owner: LinkOwner | null;
}

export interface AdminMessage {
  id: number;
  name: string;
  email: string;
  topic: string;
  message: string;
  created_at: string;
  handled_at: string | null;
  handled_by: { id: number; name: string } | null;
}

export interface ActivityEntry {
  id: number;
  /** null for changes made with the owner's server command (`python -m app.cli`). */
  admin_id: number | null;
  admin_email: string;
  admin_role: string;
  action: string;
  target_type: string;
  target_id: number;
  target_label: string;
  details: Record<string, unknown>;
  created_at: string;
}

export type DomainStatus = "pending" | "verified";

/** A branded domain as an admin sees it: never its verification token. */
export interface AdminDomain {
  id: number;
  hostname: string;
  status: DomainStatus;
  verified_at: string | null;
  last_checked_at: string | null;
  last_check_error: string | null;
  created_at: string;
  /** Links on the domain that aren't deleted; removing the domain deletes them. */
  link_count: number;
  /** The owner's redirects for the domain's root and for unknown codes; null when off. */
  root_redirect_url: string | null;
  not_found_redirect_url: string | null;
}

export type ApiKeyAccess = "read" | "full";

/** An API key as listed: never the key itself, only its first characters. */
export interface AdminApiKey {
  id: number;
  name: string;
  prefix: string;
  access: ApiKeyAccess;
  created_at: string;
  last_used_at: string | null;
}

export interface AdminStats {
  users: { total: number; active: number; blocked: number; deleted: number; admins: number };
  links: {
    total: number;
    /** Links that redirect right now. */
    active: number;
    expired: number;
    disabled: number;
    deleted: number;
    owner_unavailable: number;
  };
  messages: { total: number; open: number };
  recent_users: AdminUser[];
  recent_links: AdminLink[];
}

export const PAGE_SIZE = 20;

const ADMIN_API = "/api/v1/admin";

type QueryValue = string | number | null | undefined;

/** Adds the non-empty values as a query string. */
function withQuery(path: string, params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

export function getStats(): Promise<AdminStats> {
  return apiRequest(`${ADMIN_API}/stats`, { fallbackError: "Couldn't load the overview." });
}

// Accounts -----------------------------------------------------------------------------------------

export type UserFilters = { q: string; role: "" | Role; state: "all" | AccountState; sort: UserSort; page: number };

export function listUsers(filters: UserFilters): Promise<Paged<AdminUser>> {
  return apiRequest(withQuery(`${ADMIN_API}/users`, { ...filters, page_size: PAGE_SIZE }), {
    fallbackError: "Couldn't load accounts.",
  });
}

export function getUser(id: number): Promise<AdminUserDetail> {
  return apiRequest(`${ADMIN_API}/users/${id}`, { fallbackError: "Couldn't load the account." });
}

export function listUserLinks(
  id: number,
  filters: { status: LinkStatusFilter; page: number },
): Promise<Paged<AdminLink>> {
  return apiRequest(withQuery(`${ADMIN_API}/users/${id}/links`, { ...filters, page_size: PAGE_SIZE }), {
    fallbackError: "Couldn't load this account's links.",
  });
}

export function blockUser(id: number): Promise<AdminUser> {
  return apiRequest(`${ADMIN_API}/users/${id}/block`, { method: "POST", fallbackError: "Couldn't block the account." });
}

export function unblockUser(id: number): Promise<AdminUser> {
  return apiRequest(`${ADMIN_API}/users/${id}/unblock`, {
    method: "POST",
    fallbackError: "Couldn't unblock the account.",
  });
}

/** Soft delete. The backend checks that `confirmEmail` matches the account's email. */
export function deleteUser(id: number, confirmEmail: string): Promise<AdminUser> {
  return apiRequest(`${ADMIN_API}/users/${id}`, {
    method: "DELETE",
    body: { confirm_email: confirmEmail },
    fallbackError: "Couldn't delete the account.",
  });
}

export async function listUserDomains(id: number): Promise<AdminDomain[]> {
  const data = await apiRequest<{ items: AdminDomain[] }>(`${ADMIN_API}/users/${id}/domains`, {
    fallbackError: "Couldn't load this account's domains.",
  });
  return data.items;
}

/** Soft-deletes the domain and its links. The owner can add the domain again. */
export async function removeUserDomain(userId: number, domainId: number): Promise<void> {
  await apiRequest<null>(`${ADMIN_API}/users/${userId}/domains/${domainId}`, {
    method: "DELETE",
    fallbackError: "Couldn't remove the domain.",
  });
}

export async function listUserApiKeys(id: number): Promise<AdminApiKey[]> {
  const data = await apiRequest<{ items: AdminApiKey[] }>(`${ADMIN_API}/users/${id}/api-keys`, {
    fallbackError: "Couldn't load this account's API keys.",
  });
  return data.items;
}

export async function revokeUserApiKey(userId: number, keyId: number): Promise<void> {
  await apiRequest<null>(`${ADMIN_API}/users/${userId}/api-keys/${keyId}`, {
    method: "DELETE",
    fallbackError: "Couldn't revoke the API key.",
  });
}

// Links --------------------------------------------------------------------------------------------

export type LinkFilters = { q: string; status: LinkStatusFilter; sort: LinkSort; page: number };

export function listLinks(filters: LinkFilters): Promise<Paged<AdminLink>> {
  return apiRequest(withQuery(`${ADMIN_API}/links`, { ...filters, page_size: PAGE_SIZE }), {
    fallbackError: "Couldn't load links.",
  });
}

export function disableLink(id: number): Promise<AdminLink> {
  return apiRequest(`${ADMIN_API}/links/${id}/disable`, { method: "POST", fallbackError: "Couldn't disable the link." });
}

export function enableLink(id: number): Promise<AdminLink> {
  return apiRequest(`${ADMIN_API}/links/${id}/enable`, { method: "POST", fallbackError: "Couldn't enable the link." });
}

export function deleteLink(id: number): Promise<AdminLink> {
  return apiRequest(`${ADMIN_API}/links/${id}`, { method: "DELETE", fallbackError: "Couldn't delete the link." });
}

// Contact messages ---------------------------------------------------------------------------------

export type MessageFilters = { q: string; state: MessageState; page: number };

export function listMessages(filters: MessageFilters): Promise<Paged<AdminMessage>> {
  return apiRequest(withQuery(`${ADMIN_API}/messages`, { ...filters, page_size: PAGE_SIZE }), {
    fallbackError: "Couldn't load messages.",
  });
}

export function markMessageHandled(id: number): Promise<AdminMessage> {
  return apiRequest(`${ADMIN_API}/messages/${id}/handled`, {
    method: "POST",
    fallbackError: "Couldn't update the message.",
  });
}

export function reopenMessage(id: number): Promise<AdminMessage> {
  return apiRequest(`${ADMIN_API}/messages/${id}/reopen`, {
    method: "POST",
    fallbackError: "Couldn't update the message.",
  });
}

/** Permanent. The activity log keeps only the message's id and topic. */
export async function deleteMessage(id: number): Promise<void> {
  await apiRequest<null>(`${ADMIN_API}/messages/${id}`, {
    method: "DELETE",
    fallbackError: "Couldn't delete the message.",
  });
}

// Activity log -------------------------------------------------------------------------------------

export type ActivityFilters = { q: string; action: string; page: number };

export function listActivity(filters: ActivityFilters): Promise<Paged<ActivityEntry>> {
  return apiRequest(withQuery(`${ADMIN_API}/activity`, { ...filters, page_size: PAGE_SIZE }), {
    fallbackError: "Couldn't load the activity log.",
  });
}

// Blocked domains ----------------------------------------------------------------------------------

/** A destination domain refused for new links, with all its subdomains (ADR-023). */
export interface BlockedDomain {
  id: number;
  hostname: string;
  reason: string;
  created_at: string;
  /** The admin who added it; null once that account is gone. */
  created_by: { id: number; name: string } | null;
}

export type BlockedDomainFilters = { q: string; page: number };

export function listBlockedDomains(filters: BlockedDomainFilters): Promise<Paged<BlockedDomain>> {
  return apiRequest(withQuery(`${ADMIN_API}/blocked-domains`, { ...filters, page_size: PAGE_SIZE }), {
    fallbackError: "Couldn't load blocked domains.",
  });
}

export function blockDomain(input: { hostname: string; reason: string }): Promise<BlockedDomain> {
  return apiRequest(`${ADMIN_API}/blocked-domains`, {
    method: "POST",
    body: input,
    fallbackError: "Couldn't block the domain.",
  });
}

export async function unblockDomain(id: number): Promise<void> {
  await apiRequest<null>(`${ADMIN_API}/blocked-domains/${id}`, {
    method: "DELETE",
    fallbackError: "Couldn't unblock the domain.",
  });
}

// Super admin --------------------------------------------------------------------------------------

export function listAdmins(): Promise<AdminUser[]> {
  return apiRequest(`${ADMIN_API}/super/admins`, { fallbackError: "Couldn't load admin accounts." });
}

/** Promote a user to admin or demote an admin to user. Super admin is granted only by the server command. */
export function changeRole(id: number, role: AssignableRole): Promise<AdminUser> {
  return apiRequest(`${ADMIN_API}/super/users/${id}/role`, {
    method: "POST",
    body: { role },
    fallbackError: "Couldn't change the role.",
  });
}

export interface CreatedAdmin {
  user: AdminUser;
  /** Shown once. The backend stores only its hash and never logs it. */
  temporary_password: string;
  /** One-time code for setting up two-factor authentication (ADR-023), shown once like the password. Null while 2FA is switched off. */
  setup_code: string | null;
  setup_code_expires_at: string | null;
}

/** A one-time 2FA setup code, shown once. */
export interface SetupCode {
  setup_code: string;
  expires_at: string;
}

/** Turns off an admin's 2FA and issues a new setup code (super admins only; not for super admins). */
export function resetTwoFactor(id: number): Promise<SetupCode> {
  return apiRequest(`${ADMIN_API}/super/users/${id}/two-factor/reset`, {
    method: "POST",
    fallbackError: "Couldn't reset two-factor authentication.",
  });
}

export function createAdmin(input: { name: string; email: string }): Promise<CreatedAdmin> {
  return apiRequest(`${ADMIN_API}/super/admins`, {
    method: "POST",
    body: input,
    fallbackError: "Couldn't create the admin account.",
  });
}
