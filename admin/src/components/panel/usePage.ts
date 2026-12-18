"use client";

import { useCallback, useEffect, useState } from "react";
import { PAGE_SIZE } from "@/lib/admin";

/**
 * Page number for a filtered list. It goes back to page 1 whenever `filterKey` changes, so a new
 * search never lands on an empty page 4. `initialPage` is the page the address bar asked for.
 */
export function usePage(filterKey: string, initialPage = 1): [number, (page: number) => void] {
  const [state, setState] = useState({ key: filterKey, page: initialPage });
  const page = state.key === filterKey ? state.page : 1;
  const setPage = useCallback((next: number) => setState({ key: filterKey, page: next }), [filterKey]);
  return [page, setPage];
}

/**
 * Moves to the last page when the current one came back empty but the list isn't: an old address
 * such as `?page=9`, or the last item on the last page was just deleted.
 */
export function useKeepPageInRange(
  result: { items: unknown[]; total: number } | null,
  loading: boolean,
  page: number,
  setPage: (page: number) => void,
): void {
  useEffect(() => {
    if (!result || loading || page <= 1 || result.items.length > 0 || result.total === 0) return;
    setPage(Math.ceil(result.total / PAGE_SIZE));
  }, [result, loading, page, setPage]);
}
