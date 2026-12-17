import { ApiError, apiRequest, getCsrfToken, setCsrfToken } from "./api";

export type Role = "user" | "admin" | "super_admin";

/** The signed-in admin, from `GET /api/v1/admin/me`. The backend reads the role from the database on every request. */
export interface AdminAccount {
  id: number;
  name: string;
  email: string;
  role: Role;
  must_change_password: boolean;
  created_at: string;
}

interface AuthSessionResponse {
  csrf_token: string;
}

/** Backend messages the panel reacts to. Keep them in step with backend/app/authorization.py and security.py. */
export const ADMIN_REQUIRED_MESSAGE = "Admin access required.";
export const SUPER_ADMIN_REQUIRED_MESSAGE = "Super admin access required.";
export const PASSWORD_CHANGE_REQUIRED_MESSAGE = "Password change required.";
export const ACCOUNT_BLOCKED_MESSAGE = "This account has been blocked.";

/** Signs in through the shared auth endpoint: the session cookie is the same one the customer site uses. */
export async function loginAccount(input: { email: string; password: string }): Promise<void> {
  const session = await apiRequest<AuthSessionResponse>("/api/v1/auth/login", {
    method: "POST",
    body: input,
    fallbackError: "Couldn't log in right now. Please try again.",
  });
  setCsrfToken(session.csrf_token);
}

/**
 * Restores the session. `/auth/me` hands back the CSRF token that writes need, then `/admin/me`
 * says whether the account may use the panel. Returns null when nobody is signed in; throws an
 * ApiError with status 403 when the signed-in account has no admin access.
 */
export async function fetchAdminAccount(): Promise<AdminAccount | null> {
  try {
    const session = await apiRequest<AuthSessionResponse>("/api/v1/auth/me", {
      fallbackError: "Couldn't verify your session.",
    });
    setCsrfToken(session.csrf_token);
  } catch (error) {
    // 401: no session. 403: the account is blocked. Either way nobody usable is signed in.
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      setCsrfToken(null);
      return null;
    }
    throw error;
  }
  return apiRequest<AdminAccount>("/api/v1/admin/me", {
    fallbackError: "Couldn't load your admin account.",
  });
}

export async function logoutAccount(): Promise<void> {
  if (!getCsrfToken()) {
    await fetchAdminAccount().catch(() => null);
  }
  try {
    await apiRequest<{ status: string }>("/api/v1/auth/logout", {
      method: "POST",
      fallbackError: "Couldn't log out cleanly.",
    });
  } finally {
    setCsrfToken(null);
  }
}

/** Replaces the signed-in admin's password. Also clears the "must change password" flag of a new admin. */
export function changePassword(input: {
  currentPassword: string;
  newPassword: string;
  /** Also revoke every API key of the account (they survive a password change otherwise). */
  revokeApiKeys: boolean;
}): Promise<AdminAccount> {
  return apiRequest<AdminAccount>("/api/v1/admin/password", {
    method: "POST",
    body: {
      current_password: input.currentPassword,
      new_password: input.newPassword,
      revoke_api_keys: input.revokeApiKeys,
    },
    fallbackError: "Couldn't change your password right now. Please try again.",
  });
}
