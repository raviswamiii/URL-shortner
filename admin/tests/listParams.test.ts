/**
 * Unit tests for the list pages' address bar query (filters and page), which keeps a list the same
 * after a reload or when the address is shared.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { SEARCH_RULE, listParamsSearch, readListParams, type ListParamRules } from "../src/lib/listParams.ts";

const RULES: ListParamRules<"q" | "state" | "sort"> = {
  q: SEARCH_RULE,
  state: { fallback: "all", options: ["all", "active", "blocked"] },
  sort: { fallback: "newest", options: ["newest", "oldest"] },
};
const DEFAULTS = { q: "", state: "all", sort: "newest" };

describe("readListParams", () => {
  test("no query gives the defaults and page 1", () => {
    assert.deepEqual(readListParams("", RULES), { values: DEFAULTS, page: 1 });
  });

  test("reads every value", () => {
    assert.deepEqual(readListParams("?q=ann+lee&state=blocked&sort=oldest&page=3", RULES), {
      values: { q: "ann lee", state: "blocked", sort: "oldest" },
      page: 3,
    });
  });

  test("unknown options fall back to the default, one value at a time", () => {
    assert.deepEqual(readListParams("?state=everything&sort=oldest", RULES).values, {
      q: "",
      state: "all",
      sort: "oldest",
    });
  });

  test("a search longer than the backend allows is dropped", () => {
    assert.equal(readListParams(`?q=${"a".repeat(201)}`, RULES).values.q, "");
    assert.equal(readListParams(`?q=${"a".repeat(200)}`, RULES).values.q, "a".repeat(200));
  });

  test("page must be a whole number from 1 to 10000", () => {
    for (const bad of ["0", "-2", "1.5", "abc", "10001", ""]) {
      assert.equal(readListParams(`?page=${bad}`, RULES).page, 1, `page=${bad}`);
    }
    assert.equal(readListParams("?page=10000", RULES).page, 10000);
  });

  test("ignores keys it has no rule for", () => {
    assert.deepEqual(readListParams("?role=admin&x=1", RULES), { values: DEFAULTS, page: 1 });
  });
});

describe("listParamsSearch", () => {
  test("defaults and page 1 give an empty query", () => {
    assert.equal(listParamsSearch(DEFAULTS, 1, RULES), "");
  });

  test("writes only what differs from the defaults", () => {
    assert.equal(listParamsSearch({ ...DEFAULTS, state: "blocked" }, 2, RULES), "?state=blocked&page=2");
  });

  test("round-trips through readListParams", () => {
    const values = { q: "team & co", state: "active", sort: "oldest" };
    const query = listParamsSearch(values, 4, RULES);
    assert.deepEqual(readListParams(query, RULES), { values, page: 4 });
  });

  test("an empty-string default (like 'all roles') is left out", () => {
    const rules: ListParamRules<"role"> = { role: { fallback: "", options: ["", "admin"] } };
    assert.equal(listParamsSearch({ role: "" }, 1, rules), "");
    assert.equal(listParamsSearch({ role: "admin" }, 1, rules), "?role=admin");
  });
});
