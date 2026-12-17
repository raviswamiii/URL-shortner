import { apiRequest } from "./api";
import type { AuthUser } from "./auth";

/** Saves the account's default expiration for new links (null = never expire). */
export async function updatePreferences(defaultExpiryDays: number | null): Promise<AuthUser> {
  return apiRequest<AuthUser>("/api/v1/account/preferences", {
    method: "PATCH",
    body: { default_expiry_days: defaultExpiryDays },
    fallbackError: "Couldn't save your default expiration right now. Please try again.",
  });
}

/**
 * Changes the account password. Every other session ends; this one stays signed in.
 * API keys keep working unless `revokeApiKeys` is set. Resolves to the number of keys revoked.
 */
export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
  revokeApiKeys: boolean;
}): Promise<number> {
  const result = await apiRequest<{ revoked_api_keys: number }>("/api/v1/account/password", {
    method: "POST",
    body: {
      current_password: input.currentPassword,
      new_password: input.newPassword,
      revoke_api_keys: input.revokeApiKeys,
    },
    fallbackError: "Couldn't change your password right now. Please try again.",
  });
  return result.revoked_api_keys;
}
