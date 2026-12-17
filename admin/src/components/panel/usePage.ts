"use client";

import { useCallback, useState } from "react";

/**
 * Page number for a filtered list. It goes back to page 1 whenever `filterKey` changes, so a new
 * search never lands on an empty page 4.
 */
export function usePage(filterKey: string): [number, (page: number) => void] {
  const [state, setState] = useState({ key: filterKey, page: 1 });
  const page = state.key === filterKey ? state.page : 1;
  const setPage = useCallback((next: number) => setState({ key: filterKey, page: next }), [filterKey]);
  return [page, setPage];
}
