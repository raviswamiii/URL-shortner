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
