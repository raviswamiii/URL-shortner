"use client";

import { useState } from "react";
import { SelectField } from "@/components/forms/fields";
import { ConfirmDialog, type PendingAction } from "@/components/panel/ConfirmDialog";
import { PageIntro } from "@/components/panel/PageIntro";
import { Pagination } from "@/components/panel/Pagination";
import { SearchField } from "@/components/panel/SearchField";
import { EmptyState, ErrorState, ListCard, LoadingRows, Notice } from "@/components/panel/states";
import { useAdminData } from "@/components/panel/useAdminData";
import { useDebouncedValue } from "@/components/panel/useDebouncedValue";
import { useInitialListParams, useListParamsInAddress } from "@/components/panel/useListParams";
import { useKeepPageInRange, usePage } from "@/components/panel/usePage";
import { LinkIcon } from "@/components/ui/icons";
import { PAGE_SIZE, listLinks, type LinkSort, type LinkStatusFilter } from "@/lib/admin";
import { SEARCH_RULE, type ListParamRules } from "@/lib/listParams";
import { LinkList } from "./LinkList";

const STATUS_OPTIONS = [
  { value: "all", label: "Any status" },
  { value: "active", label: "Redirecting" },
  { value: "expired", label: "Expired" },
  { value: "disabled", label: "Disabled" },
  { value: "owner_unavailable", label: "Owner unavailable" },
  { value: "deleted", label: "Deleted" },
];
const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "alias", label: "Short code A–Z" },
];

const LIST_RULES: ListParamRules<"q" | "status" | "sort"> = {
  q: SEARCH_RULE,
  status: { fallback: "all", options: STATUS_OPTIONS.map((option) => option.value) },
  sort: { fallback: "newest", options: SORT_OPTIONS.map((option) => option.value) },
};

/** Every short link on the platform, with disable, enable and delete. */
export function LinksView() {
  const initial = useInitialListParams(LIST_RULES);
  const [search, setSearch] = useState(initial.values.q);
  const q = useDebouncedValue(search.trim());
  const [status, setStatus] = useState(initial.values.status as LinkStatusFilter);
  const [sort, setSort] = useState(initial.values.sort as LinkSort);
  const filterKey = JSON.stringify([q, status, sort]);
  const [page, setPage] = usePage(filterKey, initial.page);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useListParamsInAddress({ q, status, sort }, page, LIST_RULES);

  const { data, error, loading, reload } = useAdminData(`${filterKey}:${page}`, () =>
    listLinks({ q, status, sort, page }),
  );
  useKeepPageInRange(data, loading, page, setPage);
  const filtered = q !== "" || status !== "all";

  let content;
  if (error) content = <ErrorState message={error} onRetry={reload} />;
  else if (!data) content = <LoadingRows label="Loading links" />;
  else if (data.items.length === 0)
    content = (
      <EmptyState
        icon={<LinkIcon width={24} height={24} />}
        title={filtered ? "No links match" : "No links yet"}
        text={filtered ? "Try another search or status." : "Links appear here as soon as anyone shortens one."}
      />
    );
  else
    content = (
      <div aria-busy={loading} className={loading ? "opacity-60" : ""}>
        <LinkList links={data.items} showOwner onAction={setPending} />
      </div>
    );

  return (
    <>
      <PageIntro>
        Search by short code or destination. Disable a link that breaks the acceptable use policy: it stops at once and
        its owner can&apos;t turn it back on.
      </PageIntro>
      <Notice message={notice} onDismiss={() => setNotice(null)} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))]">
        <SearchField
          className="sm:col-span-2 xl:col-span-1"
          label="Search"
          value={search}
          onChange={setSearch}
          placeholder="Short code or destination URL"
        />
        <SelectField
          label="Status"
          name="status"
          options={STATUS_OPTIONS}
          value={status}
          onChange={(value) => setStatus(value as LinkStatusFilter)}
        />
        <SelectField label="Sort" name="sort" options={SORT_OPTIONS} value={sort} onChange={(value) => setSort(value as LinkSort)} />
      </div>

      <ListCard title="Links" aside={data ? <p className="text-sm text-muted">{data.total.toLocaleString()} found</p> : null}>
        {content}
        {data && !error ? (
          <Pagination label="Link pages" page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
        ) : null}
      </ListCard>

      <ConfirmDialog
        action={pending}
        onClose={() => setPending(null)}
        onDone={(message) => {
          setPending(null);
          setNotice(message);
          reload();
        }}
      />
    </>
  );
}
