"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import {
  ACCOUNT_BLOCKED_MESSAGE,
  ADMIN_REQUIRED_MESSAGE,
  PASSWORD_CHANGE_REQUIRED_MESSAGE,
  SUPER_ADMIN_REQUIRED_MESSAGE,
  TWO_FACTOR_REQUIRED_MESSAGE,
  TWO_FACTOR_SETUP_REQUIRED_MESSAGE,
  fetchAdminAccount,
  loginAccount,
  logoutAccount,
  type AdminAccount,
} from "@/lib/auth";

export type AuthStatus = "loading" | "signed_out" | "signed_in" | "unavailable";

const NO_ACCESS_NOTICE = "The account you're signed in with has no admin access. Log in with an admin account.";
const EXPIRED_NOTICE = "Your session expired. Please log in again.";

type AdminAuthValue = {
  status: AuthStatus;
  account: AdminAccount | null;
  /** Message for the log in page: why the visitor was signed out. */
  notice: string | null;
  /** Why the session couldn't be checked (backend offline), when status is "unavailable". */
  loadError: string | null;
  retry: () => void;
  signIn: (email: string, password: string) => Promise<AdminAccount>;
  signOut: () => Promise<void>;
  /** Stores the account returned by a password change or 2FA check (`must_change_password`, `two_factor`). */
  updateAccount: (account: AdminAccount) => void;
  clearNotice: () => void;
  /**
   * Reacts to an error from any admin request. Returns true when it was a session or permission
   * change that the provider took over (the page then redirects); false when the page should show it.
   */
  handleAuthError: (error: unknown) => boolean;
};

const AdminAuthContext = createContext<AdminAuthValue | null>(null);

export function useAdminAuth(): AdminAuthValue {
  const value = useContext(AdminAuthContext);
  if (!value) throw new Error("useAdminAuth must be used inside AdminAuthProvider.");
  return value;
}

/** The signed-in admin. Only use inside the panel layout, which renders nothing until there is one. */
export function useAdminAccount(): AdminAccount {
  const { account } = useAdminAuth();
  if (!account) throw new Error("useAdminAccount needs a signed-in admin.");
  return account;
}

/**
 * Tracks the admin session. The session itself is the backend's HttpOnly cookie; the role comes
 * from `/admin/me` and is re-checked by the backend on every request, so a demoted or blocked
 * admin loses access on their next click.
 */
export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [account, setAccount] = useState<AdminAccount | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fetchAdminAccount()
      .then((current) => {
        if (!active) return;
        setAccount(current);
        setStatus(current ? "signed_in" : "signed_out");
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          // Signed in on the customer site with an account that isn't an admin.
          setAccount(null);
          setStatus("signed_out");
          if (error.status === 403) setNotice(NO_ACCESS_NOTICE);
          return;
        }
        setLoadError(error instanceof Error ? error.message : "Couldn't check your session.");
        setStatus("unavailable");
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setLoadError(null);
    setStatus("loading");
    setAttempt((count) => count + 1);
  }, []);

  const signOutLocally = useCallback((message: string | null) => {
    setAccount(null);
    setStatus("signed_out");
    setNotice(message);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    await loginAccount({ email, password });
    let current: AdminAccount | null;
    try {
      current = await fetchAdminAccount();
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        // A valid account, but not an admin: end the session this form just started.
        await logoutAccount().catch(() => undefined);
        throw new ApiError(403, "This account has no admin access.");
      }
      throw error;
    }
    if (!current) {
      throw new ApiError(401, "Couldn't keep you signed in. Check that your browser allows cookies for this site.");
    }
    setAccount(current);
    setNotice(null);
    setStatus("signed_in");
    return current;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logoutAccount();
    } finally {
      signOutLocally(null);
    }
  }, [signOutLocally]);

  const updateAccount = useCallback((next: AdminAccount) => setAccount(next), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  const handleAuthError = useCallback(
    (error: unknown) => {
      if (!(error instanceof ApiError)) return false;
      if (error.status === 401) {
        signOutLocally(EXPIRED_NOTICE);
        return true;
      }
      if (error.status !== 403) return false;
      if (error.message === ADMIN_REQUIRED_MESSAGE) {
        signOutLocally("Your admin access was removed.");
        return true;
      }
      if (error.message === ACCOUNT_BLOCKED_MESSAGE) {
        signOutLocally(ACCOUNT_BLOCKED_MESSAGE);
        return true;
      }
      if (error.message === PASSWORD_CHANGE_REQUIRED_MESSAGE) {
        setAccount((current) => (current ? { ...current, must_change_password: true } : current));
        return true;
      }
      // 2FA was reset by a super admin, or this session never passed it: the panel shell then
      // sends the admin to the matching step.
      if (error.message === TWO_FACTOR_SETUP_REQUIRED_MESSAGE || error.message === TWO_FACTOR_REQUIRED_MESSAGE) {
        const two_factor = error.message === TWO_FACTOR_REQUIRED_MESSAGE ? "code_required" : "setup_required";
        setAccount((current) => (current ? { ...current, two_factor } : current));
        return true;
      }
      if (error.message === SUPER_ADMIN_REQUIRED_MESSAGE) {
        // The role changed since the page loaded: refresh it so the menu matches. The page still shows the error.
        fetchAdminAccount()
          .then((current) => (current ? setAccount(current) : signOutLocally(EXPIRED_NOTICE)))
          .catch(() => undefined);
      }
      return false;
    },
    [signOutLocally],
  );

  const value = useMemo(
    () => ({
      status,
      account,
      notice,
      loadError,
      retry,
      signIn,
      signOut,
      updateAccount,
      clearNotice,
      handleAuthError,
    }),
    [status, account, notice, loadError, retry, signIn, signOut, updateAccount, clearNotice, handleAuthError],
  );

  return <AdminAuthContext value={value}>{children}</AdminAuthContext>;
}
