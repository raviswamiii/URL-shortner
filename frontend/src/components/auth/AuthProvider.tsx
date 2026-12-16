"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { fetchCurrentUser, logoutAccount, type AuthUser } from "@/lib/auth";

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  sessionNotice: string | null;
  setUser: (user: AuthUser | null) => void;
  clearSessionNotice: () => void;
  expireSession: () => void;
  refreshUser: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Tracks the signed-in user via HttpOnly cookie endpoints without storing tokens in localStorage. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const current = await fetchCurrentUser();
      setUserState(current);
      return current;
    } catch {
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then((current) => {
        if (active) setUserState(current);
      })
      .catch(() => {
        // Public pages still work if the backend is offline during static preview.
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const setUser = useCallback((nextUser: AuthUser | null) => {
    setUserState(nextUser);
    if (nextUser) {
      setSessionNotice(null);
    }
  }, []);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const expireSession = useCallback(() => {
    setUserState(null);
    setSessionNotice("Your session expired. Please log in again.");
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutAccount();
    } finally {
      setUserState(null);
      setSessionNotice(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      sessionNotice,
      setUser,
      clearSessionNotice,
      expireSession,
      refreshUser,
      logout,
    }),
    [user, isLoading, sessionNotice, setUser, clearSessionNotice, expireSession, refreshUser, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
