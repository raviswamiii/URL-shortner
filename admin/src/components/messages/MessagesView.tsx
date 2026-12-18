"use client";

import { useState } from "react";
import { useAdminAuth } from "@/components/auth/AdminAuthProvider";
import { FormStatus, SelectField } from "@/components/forms/fields";
import { ConfirmDialog, type PendingAction } from "@/components/panel/ConfirmDialog";
import { PageIntro } from "@/components/panel/PageIntro";
import { Pagination } from "@/components/panel/Pagination";
import { SearchField } from "@/components/panel/SearchField";
import { EmptyState, ErrorState, ListCard, LoadingRows, Notice } from "@/components/panel/states";
import { useAdminData } from "@/components/panel/useAdminData";
import { useDebouncedValue } from "@/components/panel/useDebouncedValue";
import { useInitialListParams, useListParamsInAddress } from "@/components/panel/useListParams";
import { useKeepPageInRange, usePage } from "@/components/panel/usePage";
import { InboxIcon } from "@/components/ui/adminIcons";
import { StatusPill } from "@/components/ui/StatusPill";
import { buttonClass } from "@/components/ui/styles";
import {
  PAGE_SIZE,
  deleteMessage,
  listMessages,
  markMessageHandled,
  reopenMessage,
  type AdminMessage,
  type MessageState,
} from "@/lib/admin";
import { formatDateTime } from "@/lib/format";
import { SEARCH_RULE, type ListParamRules } from "@/lib/listParams";

const STATE_OPTIONS = [
  { value: "open", label: "Waiting for a reply" },
  { value: "handled", label: "Handled" },
  { value: "all", label: "All messages" },
];

const LIST_RULES: ListParamRules<"q" | "state"> = {
  q: SEARCH_RULE,
  state: { fallback: "open", options: STATE_OPTIONS.map((option) => option.value) },
};

function deleteMessageAction(message: AdminMessage): PendingAction {
  return {
    title: "Delete this message?",
    description: (
      <>
        <p>
          The message from <strong className="break-all text-foreground">{message.email}</strong> is deleted for good,
          with the sender&apos;s name and address.
        </p>
        <p>The activity log keeps only its topic and when it arrived.</p>
      </>
    ),
    confirmLabel: "Delete message",
    tone: "danger",
    run: async () => {
      await deleteMessage(message.id);
      return `Deleted the message from ${message.email}.`;
    },
  };
}

/** Messages sent from the public Contact page: reply by email, then mark them handled. */
export function MessagesView() {
  const { handleAuthError } = useAdminAuth();
  const initial = useInitialListParams(LIST_RULES);
  const [search, setSearch] = useState(initial.values.q);
  const q = useDebouncedValue(search.trim());
  const [state, setState] = useState(initial.values.state as MessageState);
  const filterKey = JSON.stringify([q, state]);
  const [page, setPage] = usePage(filterKey, initial.page);
  useListParamsInAddress({ q, state }, page, LIST_RULES);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, error, loading, reload } = useAdminData(`${filterKey}:${page}`, () =>
    listMessages({ q, state, page }),
  );
  useKeepPageInRange(data, loading, page, setPage);

  // Marking handled changes nothing for the sender, so it runs without a confirmation step.
  async function toggleHandled(message: AdminMessage) {
    if (busyId !== null) return;
    setBusyId(message.id);
    setActionError(null);
    try {
      if (message.handled_at) {
        await reopenMessage(message.id);
        setNotice(`Reopened the message from ${message.email}.`);
      } else {
        await markMessageHandled(message.id);
        setNotice(`Marked the message from ${message.email} as handled.`);
      }
      reload();
    } catch (caught) {
      if (!handleAuthError(caught)) {
        setActionError(caught instanceof Error ? caught.message : "Couldn't update the message.");
      }
    } finally {
      setBusyId(null);
    }
  }

  let content;
  if (error) content = <ErrorState message={error} onRetry={reload} />;
  else if (!data) content = <LoadingRows label="Loading messages" />;
  else if (data.items.length === 0)
    content = (
      <EmptyState
        icon={<InboxIcon width={24} height={24} />}
        title={state === "open" && q === "" ? "Nothing waiting" : "No messages match"}
        text={
          state === "open" && q === ""
            ? "Every message has been handled. New ones from the Contact page appear here."
            : "Try another search or show all messages."
        }
      />
    );
  else
    content = (
      <ul aria-busy={loading} className={`divide-y-2 divide-line-soft ${loading ? "opacity-60" : ""}`}>
        {data.items.map((message) => (
          <MessageItem
            key={message.id}
            message={message}
            busy={busyId === message.id}
            onToggleHandled={() => void toggleHandled(message)}
            onDelete={() => setPending(deleteMessageAction(message))}
          />
        ))}
      </ul>
    );

  return (
    <>
      <PageIntro>
        Messages from the Contact page. Reply from your own email, then mark the message handled so others know.
      </PageIntro>
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      {actionError ? (
        <div className="mb-6">
          <FormStatus tone="error" message={actionError} />
        </div>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <SearchField label="Search" value={search} onChange={setSearch} placeholder="Name or email" />
        <SelectField label="Show" name="state" options={STATE_OPTIONS} value={state} onChange={(value) => setState(value as MessageState)} />
      </div>

      <ListCard title="Messages" aside={data ? <p className="text-sm text-muted">{data.total.toLocaleString()} found</p> : null}>
        {content}
        {data && !error ? (
          <Pagination label="Message pages" page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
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

type MessageItemProps = {
  message: AdminMessage;
  busy: boolean;
  onToggleHandled: () => void;
  onDelete: () => void;
};

function MessageItem({ message, busy, onToggleHandled, onDelete }: MessageItemProps) {
  const handled = message.handled_at !== null;
  // Encoded: the sender typed this address, and "?" or "&" in it would add mail headers.
  const replyHref = `mailto:${encodeURIComponent(message.email)}?subject=${encodeURIComponent(`Re: ${message.topic}`)}`;

  return (
    <li className="px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold break-words">{message.name}</p>
          <p className="text-sm break-all text-muted">{message.email}</p>
          <p className="mt-1 text-xs text-muted">
            {message.topic} · {formatDateTime(message.created_at)}
          </p>
        </div>
        <StatusPill tone={handled ? "neutral" : "attention"}>{handled ? "Handled" : "Waiting"}</StatusPill>
      </div>
      <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-wrap">{message.message}</p>
      {handled ? (
        <p className="mt-3 text-xs text-muted">
          Handled by {message.handled_by?.name ?? "a former admin"} on {formatDateTime(message.handled_at)}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={replyHref} className={buttonClass("secondary", "sm")}>
          Reply by email
        </a>
        <button
          type="button"
          onClick={onToggleHandled}
          disabled={busy}
          className={`${buttonClass(handled ? "secondary" : "primary", "sm")} disabled:opacity-60`}
        >
          {busy ? "Saving..." : handled ? "Reopen" : "Mark handled"}
        </button>
        <button type="button" onClick={onDelete} className={buttonClass("danger", "sm")}>
          Delete
        </button>
      </div>
    </li>
  );
}
