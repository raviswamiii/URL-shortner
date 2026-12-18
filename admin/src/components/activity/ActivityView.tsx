"use client";

import Link from "next/link";
import { useState } from "react";
import { SelectField } from "@/components/forms/fields";
import { PageIntro } from "@/components/panel/PageIntro";
import { Pagination } from "@/components/panel/Pagination";
import { SearchField } from "@/components/panel/SearchField";
import { EmptyState, ErrorState, ListCard, LoadingRows } from "@/components/panel/states";
import { useAdminData } from "@/components/panel/useAdminData";
import { useDebouncedValue } from "@/components/panel/useDebouncedValue";
import { useInitialListParams, useListParamsInAddress } from "@/components/panel/useListParams";
import { useKeepPageInRange, usePage } from "@/components/panel/usePage";
import { ActivityIcon } from "@/components/ui/adminIcons";
import { PAGE_SIZE, listActivity, type ActivityEntry } from "@/lib/admin";
import { ACTION_LABELS, actionLabel, formatDateTime, roleLabel } from "@/lib/format";
import { SEARCH_RULE, type ListParamRules } from "@/lib/listParams";

const ACTION_OPTIONS = [
  { value: "", label: "All actions" },
  ...Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label })),
];

const LIST_RULES: ListParamRules<"q" | "action"> = {
  q: SEARCH_RULE,
  action: { fallback: "", options: ACTION_OPTIONS.map((option) => option.value) },
};

/** The append-only record of every change made in the panel. Nothing here can be edited. */
export function ActivityView() {
  const initial = useInitialListParams(LIST_RULES);
  const [search, setSearch] = useState(initial.values.q);
  const q = useDebouncedValue(search.trim());
  const [action, setAction] = useState(initial.values.action);
  const filterKey = JSON.stringify([q, action]);
  const [page, setPage] = usePage(filterKey, initial.page);
  useListParamsInAddress({ q, action }, page, LIST_RULES);

  const { data, error, loading, reload } = useAdminData(`${filterKey}:${page}`, () =>
    listActivity({ q, action, page }),
  );
  useKeepPageInRange(data, loading, page, setPage);

  let content;
  if (error) content = <ErrorState message={error} onRetry={reload} />;
  else if (!data) content = <LoadingRows label="Loading the activity log" />;
  else if (data.items.length === 0)
    content = (
      <EmptyState
        icon={<ActivityIcon width={24} height={24} />}
        title={q || action ? "No entries match" : "Nothing recorded yet"}
        text={q || action ? "Try another search or action." : "Changes made in the panel are recorded here."}
      />
    );
  else
    content = (
      <ul aria-busy={loading} className={`divide-y-2 divide-line-soft ${loading ? "opacity-60" : ""}`}>
        {data.items.map((entry) => (
          <ActivityItem key={entry.id} entry={entry} />
        ))}
      </ul>
    );

  return (
    <>
      <PageIntro>
        Every change made in the panel or with the owner&apos;s server command, newest first. Entries
        can&apos;t be edited or deleted, by anyone.
      </PageIntro>

      <div className="mb-6 grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <SearchField label="Search" value={search} onChange={setSearch} placeholder="Admin email or target" />
        <SelectField label="Action" name="action" options={ACTION_OPTIONS} value={action} onChange={setAction} />
      </div>

      <ListCard title="Activity" aside={data ? <p className="text-sm text-muted">{data.total.toLocaleString()} {data.total === 1 ? "entry" : "entries"}</p> : null}>
        {content}
        {data && !error ? (
          <Pagination label="Activity pages" page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
        ) : null}
      </ListCard>
    </>
  );
}

function ActivityItem({ entry }: { entry: ActivityEntry }) {
  const details = describeDetails(entry);
  return (
    <li className="flex flex-col gap-1 px-5 py-4 md:flex-row md:items-start md:gap-6">
      <p className="shrink-0 text-sm text-muted md:w-44">{formatDateTime(entry.created_at)}</p>
      <div className="min-w-0 flex-1">
        <p className="text-sm break-words">
          <span className="font-semibold">{actionLabel(entry.action)}</span> <Target entry={entry} />
        </p>
        <p className="mt-0.5 text-xs break-all text-muted">
          {entry.admin_id === null
            ? "by the owner's server command"
            : `by ${entry.admin_email} (${roleLabel(entry.admin_role)})`}
        </p>
        {details ? <p className="mt-1 text-xs break-all text-muted">{details}</p> : null}
      </div>
    </li>
  );
}

function Target({ entry }: { entry: ActivityEntry }) {
  if (entry.target_type === "user") {
    return (
      <Link href={`/users/${entry.target_id}`} className="break-all underline underline-offset-4">
        {entry.target_label}
      </Link>
    );
  }
  if (entry.target_type === "link") return <span className="font-mono">/{entry.target_label}</span>;
  if (entry.target_type === "domain") return <span className="font-mono break-all">{entry.target_label}</span>;
  // API key labels are "name (prefix…)"; purge labels are "from before <date>". Neither reads well in quotes.
  if (entry.target_type === "api_key" || entry.target_type === "clicks") return <span>{entry.target_label}</span>;
  return <span>&ldquo;{entry.target_label}&rdquo;</span>;
}

/** Readable summary of the entry's extra details, such as a role change or a link's destination. */
function describeDetails(entry: ActivityEntry): string | null {
  const { details } = entry;
  const isRoleChange = entry.action === "user.role" || entry.action.startsWith("super_admin.");
  if (isRoleChange && typeof details.from === "string" && typeof details.to === "string") {
    return `${roleLabel(details.from)} to ${roleLabel(details.to)}`;
  }
  const parts: string[] = [];
  if (typeof details.url === "string") parts.push(`Destination: ${details.url}`);
  if (typeof details.role === "string" && entry.target_type === "user") parts.push(`Role: ${roleLabel(details.role)}`);
  if (typeof details.received_at === "string") parts.push(`Received ${formatDateTime(details.received_at)}`);
  if (typeof details.owner_email === "string") parts.push(`Owner: ${details.owner_email}`);
  if (typeof details.links_removed === "number") parts.push(countLabel(details.links_removed, "link") + " deleted");
  if (typeof details.access === "string") parts.push(details.access === "full" ? "Full access" : "Read only");
  if (typeof details.deleted === "number") parts.push(countLabel(details.deleted, "click") + " deleted");
  return parts.length > 0 ? parts.join(" · ") : null;
}

function countLabel(count: number, noun: string): string {
  return `${count.toLocaleString()} ${noun}${count === 1 ? "" : "s"}`;
}
