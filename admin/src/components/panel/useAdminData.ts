"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { useAdminAuth } from "@/components/auth/AdminAuthProvider";

type Result<T> = { forKey: string; data: T | null; error: string | null };

/**
 * Loads data for a panel page and loads it again whenever `key` changes (put the filters in the
 * key). While a new request runs, the previous data stays visible, so paging doesn't flash empty.
 * Session and permission errors go to the auth provider, which redirects; other errors are returned.
 */
export function useAdminData<T>(key: string, load: () => Promise<T>) {
  const { handleAuthError } = useAdminAuth();
  const [reloads, setReloads] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);
  const requestKey = `${key}#${reloads}`;

  const runLoad = useEffectEvent(load);
  const shouldShowError = useEffectEvent((error: unknown) => !handleAuthError(error));

  useEffect(() => {
    let active = true;
    runLoad()
      .then((data) => {
        if (active) setResult({ forKey: requestKey, data, error: null });
      })
      .catch((error: unknown) => {
        if (!active || !shouldShowError(error)) return;
        const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
        setResult((current) => ({ forKey: requestKey, data: current?.data ?? null, error: message }));
      });
    return () => {
      active = false;
    };
  }, [requestKey]);

  const reload = useCallback(() => setReloads((count) => count + 1), []);

  return {
    data: result?.data ?? null,
    error: result?.forKey === requestKey ? result.error : null,
    loading: result?.forKey !== requestKey,
    reload,
  };
}
