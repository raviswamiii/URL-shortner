"use client";

import { SelectField } from "@/components/forms/fields";
import type { LinkListQuery, LinkSort, LinkStatusFilter } from "@/lib/links";

export type LinkFilterValues = Pick<LinkListQuery, "q" | "tag" | "status" | "sort">;

const STATUS_OPTIONS: { value: LinkStatusFilter; label: string }[] = [
  { value: "all", label: "All links" },
  { value: "active", label: "Active" },
  { value: "expiring", label: "Expiring soon" },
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
};

/** Status, tag and sort menus in the links table header. Search lives in the dashboard's top bar. */
export function LinkFilters({ values, tags, onChange }: LinkFiltersProps) {
  const tagOptions = [{ value: "", label: "All tags" }, ...tags.map((tag) => ({ value: tag, label: tag }))];
  // Keep a selected tag listed even after its last link loses it, so the menu shows the real filter.
  if (values.tag && !tags.includes(values.tag)) tagOptions.push({ value: values.tag, label: values.tag });

  return (
    <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3 lg:w-auto lg:min-w-[34rem]">
      <SelectField
        label="Status"
        name="status"
        value={values.status}
        onChange={(next) => onChange({ status: next as LinkStatusFilter })}
        options={STATUS_OPTIONS}
      />
      <SelectField
        label="Tag"
        name="tag"
        value={values.tag}
        onChange={(next) => onChange({ tag: next })}
        options={tagOptions}
      />
      <SelectField
        label="Sort"
        name="sort"
        value={values.sort}
        onChange={(next) => onChange({ sort: next as LinkSort })}
        options={SORT_OPTIONS}
        className="col-span-2 sm:col-span-1"
      />
    </div>
  );
}
