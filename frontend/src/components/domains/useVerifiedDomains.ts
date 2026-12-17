"use client";

import { useEffect, useState } from "react";
import { isSessionExpired } from "@/lib/api";
import { listDomains, type BrandedDomain } from "@/lib/domains";

/**
 * The user's verified domains, for choosing where a new link lives. If they can't be loaded,
 * `error` says so and new links simply use the default domain.
 * `onSessionExpired` must be stable (the dashboard's comes from useCallback).
 */
export function useVerifiedDomains(onSessionExpired: () => void): {
  domains: BrandedDomain[];
  error: string | null;
} {
  const [state, setState] = useState<{ domains: BrandedDomain[]; error: string | null }>({
    domains: [],
    error: null,
  });

  useEffect(() => {
    let active = true;
    listDomains()
      .then((list) => {
        if (active) setState({ domains: list.items.filter((item) => item.status === "verified"), error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isSessionExpired(error)) {
          onSessionExpired();
          return;
        }
        setState({ domains: [], error: "Couldn't load your domains, so new links use the default domain." });
      });
    return () => {
      active = false;
    };
  }, [onSessionExpired]);

  return state;
}
