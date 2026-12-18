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
import { UsersIcon } from "@/components/ui/adminIcons";
import { PAGE_SIZE, listUsers, type AccountState, type UserSort } from "@/lib/admin";
import type { Role } from "@/lib/auth";
import { SEARCH_RULE, type ListParamRules } from "@/lib/listParams";
import { UserModerationButtons } from "./UserModerationButtons";
import { UserRow } from "./UserRow";

const ROLE_OPTIONS = [
  { value: "", label: "All roles" },
  { value: "user", label: "Users" },
  { value: "admin", label: "Admins" },
  { value: "super_admin", label: "Super admins" },
];
const STATE_OPTIONS = [
  { value: "all", label: "Any state" },
  { value: "active", label: "Active" },
  { value: "blocked", label: "Blocked" },
  { value: "deleted", label: "Deleted" },
];
const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name A–Z" },
  { value: "email", label: "Email A–Z" },
];

const LIST_RULES: ListParamRules<"q" | "role" | "state" | "sort"> = {
  q: SEARCH_RULE,
  role: { fallback: "", options: ROLE_OPTIONS.map((option) => option.value) },
  state: { fallback: "all", options: STATE_OPTIONS.map((option) => option.value) },
  sort: { fallback: "newest", options: SORT_OPTIONS.map((option) => option.value) },
};

/** Every account, searchable and filterable, with block, unblock and delete. */
export function UsersView() {
  const initial = useInitialListParams(LIST_RULES);
  const [search, setSearch] = useState(initial.values.q);
  const q = useDebouncedValue(search.trim());
  const [role, setRole] = useState(initial.values.role as "" | Role);
  const [state, setState] = useState(initial.values.state as "all" | AccountState);
  const [sort, setSort] = useState(initial.values.sort as UserSort);
  const filterKey = JSON.stringify([q, role, state, sort]);
  const [page, setPage] = usePage(filterKey, initial.page);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useListParamsInAddress({ q, role, state, sort }, page, LIST_RULES);

  const { data, error, loading, reload } = useAdminData(`${filterKey}:${page}`, () =>
    listUsers({ q, role, state, sort, page }),
  );
  useKeepPageInRange(data, loading, page, setPage);
  const filtered = q !== "" || role !== "" || state !== "all";

  let content;
  if (error) content = <ErrorState message={error} onRetry={reload} />;
  else if (!data) content = <LoadingRows label="Loading accounts" />;
  else if (data.items.length === 0)
    content = (
      <EmptyState
        icon={<UsersIcon width={24} height={24} />}
        title={filtered ? "No accounts match" : "No accounts yet"}
        text={filtered ? "Try another search or filter." : "Accounts appear here as people sign up."}
      />
    );
  else
    content = (
      <ul aria-busy={loading} className={`divide-y-2 divide-line-soft ${loading ? "opacity-60" : ""}`}>
        {data.items.map((user) => (
          <UserRow key={user.id} user={user} actions={<UserModerationButtons user={user} onAction={setPending} />} />
        ))}
      </ul>
    );

  return (
    <>
      <PageIntro>
        Find an account and open it for details. Blocking or deleting an account ends its sessions and stops its links
        at once.
      </PageIntro>
      <Notice message={notice} onDismiss={() => setNotice(null)} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
        <SearchField
          className="sm:col-span-2 xl:col-span-1"
          label="Search"
          value={search}
          onChange={setSearch}
          placeholder="Name or email"
        />
        <SelectField label="Role" name="role" options={ROLE_OPTIONS} value={role} onChange={(value) => setRole(value as "" | Role)} />
        <SelectField
          label="State"
          name="state"
          options={STATE_OPTIONS}
          value={state}
          onChange={(value) => setState(value as "all" | AccountState)}
        />
        <SelectField label="Sort" name="sort" options={SORT_OPTIONS} value={sort} onChange={(value) => setSort(value as UserSort)} />
      </div>

      <ListCard
        title="Accounts"
        aside={data ? <p className="text-sm text-muted">{data.total.toLocaleString()} found</p> : null}
      >
        {content}
        {data && !error ? (
          <Pagination label="Account pages" page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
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
