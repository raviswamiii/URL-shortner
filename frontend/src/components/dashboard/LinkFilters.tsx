"use client";

import { useEffect, useRef, useState } from "react";
import { SelectField, TextField } from "@/components/forms/fields";
import { buttonClass } from "@/components/ui/styles";
import type { LinkListQuery, LinkSort, LinkStatusFilter } from "@/lib/links";

const SEARCH_DELAY_MS = 300;

export type LinkFilterValues = Pick<LinkListQuery, "q" | "tag" | "status" | "sort">;

const STATUS_OPTIONS: { value: LinkStatusFilter; label: string }[] = [
  { value: "all", label: "All links" },
  { value: "active", label: "Active" },
  { value: "expired", label: "Expired" },
];

const SORT_OPTIONS: { value: LinkSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "alias", label: "Alias A–Z" },
  { value: "expiring", label: "Expiring soonest" },
];

type LinkFiltersProps = {
  values: LinkFilterValues;
  tags: string[];
  onChange: (changes: Partial<LinkFilterValues>) => void;
  onClear: () => void;
};

/** Search box and filter/sort menus for the saved links list. Search waits for typing to pause. */
export function LinkFilters({ values, tags, onChange, onClear }: LinkFiltersProps) {
  const [search, setSearch] = useState(values.q);
  const searchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current !== null) window.clearTimeout(searchTimerRef.current);
    };
  }, []);

  function handleSearchChange(value: string) {
    setSearch(value);
    if (searchTimerRef.current !== null) window.clearTimeout(searchTimerRef.current);
    searchTimerRef.current = window.setTimeout(() => onChange({ q: value }), SEARCH_DELAY_MS);
  }

  function handleClear() {
    if (searchTimerRef.current !== null) window.clearTimeout(searchTimerRef.current);
    setSearch("");
    onClear();
  }

  const isFiltered = search.trim() !== "" || values.tag !== "" || values.status !== "all";
  const tagOptions = [{ value: "", label: "All tags" }, ...tags.map((tag) => ({ value: tag, label: tag }))];
  // Keep a selected tag listed even after its last link loses it, so the menu shows the real filter.
  if (values.tag && !tags.includes(values.tag)) tagOptions.push({ value: values.tag, label: values.tag });

  return (
    <div role="search" aria-label="Filter saved links" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
      <TextField
        label="Search"
        name="q"
        type="search"
        value={search}
        onChange={(event) => handleSearchChange(event.target.value)}
        placeholder="Alias or destination"
        maxLength={200}
        className="sm:col-span-2 lg:col-span-1"
      />
      <SelectField
        label="Tag"
        name="tag"
        value={values.tag}
        onChange={(event) => onChange({ tag: event.target.value })}
        options={tagOptions}
      />
      <SelectField
        label="Status"
        name="status"
        value={values.status}
        onChange={(event) => onChange({ status: event.target.value as LinkStatusFilter })}
        options={STATUS_OPTIONS}
      />
      <SelectField
        label="Sort"
        name="sort"
        value={values.sort}
        onChange={(event) => onChange({ sort: event.target.value as LinkSort })}
        options={SORT_OPTIONS}
      />
      {isFiltered ? (
        <div className="sm:col-span-2 lg:col-span-4">
          <button type="button" onClick={handleClear} className={buttonClass("secondary", "sm")}>
            Clear filters
          </button>
        </div>
      ) : null}
    </div>
  );
}
