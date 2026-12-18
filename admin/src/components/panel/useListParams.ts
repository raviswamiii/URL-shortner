"use client";

import { useEffect, useState } from "react";
import { listParamsSearch, readListParams, type ListParamRules, type ListParams } from "@/lib/listParams";

/**
 * The filters and page a list page starts with, read once from the address bar. List pages only
 * render in the browser (PanelShell waits for the session), so `window` is there.
 */
export function useInitialListParams<K extends string>(rules: ListParamRules<K>): ListParams<K> {
  const [initial] = useState(() =>
    readListParams(typeof window === "undefined" ? "" : window.location.search, rules),
  );
  return initial;
}

/**
 * Keeps the address bar in step with the filters and page. Replacing (not pushing) the entry keeps
 * Back for leaving the page rather than stepping through every filter change.
 */
export function useListParamsInAddress<K extends string>(
  values: Record<K, string>,
  page: number,
  rules: ListParamRules<K>,
): void {
  const query = listParamsSearch(values, page, rules);
  useEffect(() => {
    if (window.location.search !== query) {
      window.history.replaceState(null, "", `${window.location.pathname}${query}`);
    }
  }, [query]);
}
