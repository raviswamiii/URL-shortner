import { apiRequest } from "./api";

/** "pending": waiting for its TXT record; "verified": it serves the owner's links. */
export type DomainStatus = "pending" | "verified";

/** A record to add at the domain's DNS provider. */
export interface DnsRecord {
  type: "TXT" | "CNAME";
  name: string;
  value: string;
}

export interface BrandedDomain {
  id: number;
  hostname: string;
  status: DomainStatus;
  verified_at: string | null;
  last_checked_at: string | null;
  /** Why the last ownership check failed, ready to show. */
  last_check_error: string | null;
  created_at: string;
  /** Links on the domain that aren't deleted. */
  link_count: number;
  /** Where `https://<hostname>/` sends visitors; null answers "not found". */
  root_redirect_url: string | null;
  /** Where codes that don't exist on the domain send visitors; null answers "not found". */
  not_found_redirect_url: string | null;
  /** Proves ownership. */
  verification_record: DnsRecord;
  /** Sends the domain's visits to the app. */
  routing_record: DnsRecord;
}

export interface DomainList {
  items: BrandedDomain[];
  /** Most domains one account may have, pending ones included. */
  limit: number;
}

/** The signed-in user's domains, newest first. */
export async function listDomains(): Promise<DomainList> {
  return apiRequest<DomainList>("/api/v1/domains", {
    fallbackError: "Couldn't load your domains right now.",
  });
}

/** Adds a domain as pending; it serves nothing until its TXT record is verified. */
export async function addDomain(hostname: string): Promise<BrandedDomain> {
  return apiRequest<BrandedDomain>("/api/v1/domains", {
    method: "POST",
    body: { hostname },
    fallbackError: "Couldn't add that domain right now. Please try again.",
  });
}

/** Asks the backend to look for the domain's TXT record now. */
export async function verifyDomain(id: number): Promise<BrandedDomain> {
  return apiRequest<BrandedDomain>(`/api/v1/domains/${id}/verify`, {
    method: "POST",
    fallbackError: "Couldn't check that domain right now. Please try again.",
  });
}

export interface DomainRedirects {
  root_redirect_url: string | null;
  not_found_redirect_url: string | null;
}

/** Sets or clears the domain's redirects; null turns one off. */
export async function updateDomainRedirects(id: number, redirects: DomainRedirects): Promise<BrandedDomain> {
  return apiRequest<BrandedDomain>(`/api/v1/domains/${id}`, {
    method: "PATCH",
    body: redirects,
    fallbackError: "Couldn't save the redirects right now. Please try again.",
  });
}

/** Removes a domain; its links stop working and are deleted. */
export async function removeDomain(id: number): Promise<void> {
  await apiRequest<null>(`/api/v1/domains/${id}`, {
    method: "DELETE",
    fallbackError: "Couldn't remove that domain right now. Please try again.",
  });
}
