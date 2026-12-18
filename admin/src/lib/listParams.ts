/**
 * A list page's filters and page number in the address bar, such as `/users?state=blocked&page=2`,
 * so a reload or a shared address shows the same list. Pure functions; the hook that uses them is
 * components/panel/useListParams.ts.
 */

/** One filter: its default, and either the values it may take or its longest allowed text. */
export type ListParamRule = { fallback: string; options?: readonly string[]; maxLength?: number };
export type ListParamRules<K extends string> = Record<K, ListParamRule>;
export type ListParams<K extends string> = { values: Record<K, string>; page: number };

// The backend's limits (backend/app/admin/routes.py: Search, Page).
export const SEARCH_RULE: ListParamRule = { fallback: "", maxLength: 200 };
const MAX_PAGE = 10_000;

function isAllowed(value: string, rule: ListParamRule): boolean {
  if (rule.options) return rule.options.includes(value);
  return value.length <= (rule.maxLength ?? SEARCH_RULE.maxLength ?? 0);
}

/** Reads the filters and page from a query string. Missing or invalid values give the defaults. */
export function readListParams<K extends string>(search: string, rules: ListParamRules<K>): ListParams<K> {
  const params = new URLSearchParams(search);
  const values = {} as Record<K, string>;
  for (const key of Object.keys(rules) as K[]) {
    const raw = params.get(key);
    values[key] = raw !== null && isAllowed(raw, rules[key]) ? raw : rules[key].fallback;
  }
  const page = Number(params.get("page"));
  return { values, page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1 };
}

/** The query string for these filters and page; defaults are left out, so no filters gives "". */
export function listParamsSearch<K extends string>(
  values: Record<K, string>,
  page: number,
  rules: ListParamRules<K>,
): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(rules) as K[]) {
    if (values[key] !== rules[key].fallback) params.set(key, values[key]);
  }
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `?${query}` : "";
}
