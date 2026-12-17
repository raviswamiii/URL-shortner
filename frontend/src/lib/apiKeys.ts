import { apiRequest } from "./api";

/** "read": list links, analytics, tags and domains. "full": also create, change and delete links. */
export type ApiKeyAccess = "read" | "full";

/** An API key as listed: never the key itself, only its first characters. */
export interface ApiKey {
  id: number;
  name: string;
  /** The key's first 12 characters, to tell keys apart. */
  prefix: string;
  access: ApiKeyAccess;
  created_at: string;
  /** Updated at most once a minute. */
  last_used_at: string | null;
}

export interface ApiKeyList {
  items: ApiKey[];
  /** Most live keys one account may have. */
  limit: number;
}

/** Returned once, when a key is created: `secret` is the only copy, so show it and drop it. */
export interface CreatedApiKey {
  api_key: ApiKey;
  secret: string;
}

/** The signed-in user's live keys, newest first. */
export async function listApiKeys(): Promise<ApiKeyList> {
  return apiRequest<ApiKeyList>("/api/v1/api-keys", {
    fallbackError: "Couldn't load your API keys right now.",
  });
}

/** Creates a key; the account password confirms it's really the owner. */
export async function createApiKey(input: {
  name: string;
  access: ApiKeyAccess;
  password: string;
}): Promise<CreatedApiKey> {
  return apiRequest<CreatedApiKey>("/api/v1/api-keys", {
    method: "POST",
    body: input,
    fallbackError: "Couldn't create the key right now. Please try again.",
  });
}

/** Revokes a key; requests with it fail from then on. */
export async function revokeApiKey(id: number): Promise<void> {
  await apiRequest<null>(`/api/v1/api-keys/${id}`, {
    method: "DELETE",
    fallbackError: "Couldn't revoke that key right now. Please try again.",
  });
}
