"use client";

import { SelectField } from "@/components/forms/fields";
import type { LinkListQuery, LinkSort } from "@/lib/links";

export type LinkFilterValues = Pick<LinkListQuery, "q" | "tag" | "status" | "sort">;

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

/**
 * Tag and sort menus in the links table header. Search lives in the dashboard's top bar and
 * status in the overview cards, so neither has a control here.
 */
export function LinkFilters({ values, tags, onChange }: LinkFiltersProps) {
  const tagOptions = [{ value: "", label: "All tags" }, ...tags.map((tag) => ({ value: tag, label: tag }))];
  // Keep a selected tag listed even after its last link loses it, so the menu shows the real filter.
  if (values.tag && !tags.includes(values.tag)) tagOptions.push({ value: values.tag, label: values.tag });

  return (
    <div className="grid w-full grid-cols-2 gap-3 sm:w-[24rem]">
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
      />
    </div>
  );
}
