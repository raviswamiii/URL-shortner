/**
 * Unit tests for the Links page's address bar query (filters and page), which keeps the list
 * the same after a reload or when the address is shared.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DEFAULT_LINK_FILTERS, linkListSearch, parseLinkListSearch } from "../src/lib/linkListParams.ts";

describe("parseLinkListSearch", () => {
  test("no query gives the defaults and page 1", () => {
    assert.deepEqual(parseLinkListSearch(""), { filters: DEFAULT_LINK_FILTERS, page: 1 });
  });

  test("reads every value", () => {
    assert.deepEqual(parseLinkListSearch("?q=team+docs&tag=q4&status=expiring&sort=alias&page=3"), {
      filters: { q: "team docs", tag: "q4", status: "expiring", sort: "alias" },
      page: 3,
    });
  });

  test("invalid values fall back to the defaults", () => {
    const tooLongQuery = "a".repeat(201);
    const tooLongTag = "t".repeat(65);
    assert.deepEqual(
      parseLinkListSearch(`?q=${tooLongQuery}&tag=${tooLongTag}&status=deleted&sort=random&page=0`),
      { filters: DEFAULT_LINK_FILTERS, page: 1 },
    );
    for (const page of ["-2", "1.5", "abc", "10001"]) {
      assert.equal(parseLinkListSearch(`?page=${page}`).page, 1, page);
    }
  });

  test("values at the backend's limits are kept", () => {
    const parsed = parseLinkListSearch(`?q=${"a".repeat(200)}&tag=${"t".repeat(64)}&page=10000`);
    assert.equal(parsed.filters.q.length, 200);
    assert.equal(parsed.filters.tag.length, 64);
    assert.equal(parsed.page, 10000);
  });
});

describe("linkListSearch", () => {
  test("defaults give an empty query", () => {
    assert.equal(linkListSearch(DEFAULT_LINK_FILTERS, 1), "");
  });

  test("only values that differ from the defaults are written", () => {
    assert.equal(linkListSearch({ ...DEFAULT_LINK_FILTERS, status: "active" }, 2), "?status=active&page=2");
  });

  test("round-trips through parseLinkListSearch, special characters included", () => {
    const filters = { q: "café & co/?#", tag: "naïve", status: "expired", sort: "oldest" } as const;
    assert.deepEqual(parseLinkListSearch(linkListSearch(filters, 7)), { filters, page: 7 });
  });
});
