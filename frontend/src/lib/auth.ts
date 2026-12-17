import { ApiError, apiRequest, getCsrfToken, setCsrfToken } from "./api";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  /** Days until new links expire; null means new links never expire. */
  default_expiry_days: number | null;
  created_at: string;
}

interface AuthSessionResponse {
  user: AuthUser;
  csrf_token: string;
}

export async function registerAccount(input: {
  name: string;
  email: string;
  password: string;
  termsAccepted: boolean;
}): Promise<AuthUser> {
  const session = await apiRequest<AuthSessionResponse>("/api/v1/auth/register", {
    method: "POST",
    body: {
      name: input.name,
      email: input.email,
      password: input.password,
      terms_accepted: input.termsAccepted,
    },
    fallbackError: "Couldn't create your account right now. Please try again.",
  });
  setCsrfToken(session.csrf_token);
  return session.user;
}

export async function loginAccount(input: { email: string; password: string }): Promise<AuthUser> {
  const session = await apiRequest<AuthSessionResponse>("/api/v1/auth/login", {
    method: "POST",
    body: {
      email: input.email,
      password: input.password,
    },
    fallbackError: "Couldn't log in right now. Please try again.",
  });
  setCsrfToken(session.csrf_token);
  return session.user;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const session = await apiRequest<AuthSessionResponse>("/api/v1/auth/me", {
      fallbackError: "Couldn't verify your session.",
    });
    setCsrfToken(session.csrf_token);
    return session.user;
  } catch (error) {
    // 401: no valid session. 403: the account was blocked by a moderator. Both mean signed out;
    // the login form shows the blocked message if they try to sign in again.
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      setCsrfToken(null);
      return null;
    }
    throw error;
  }
}

export async function logoutAccount(): Promise<void> {
  if (!getCsrfToken()) {
    await fetchCurrentUser().catch(() => null);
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
