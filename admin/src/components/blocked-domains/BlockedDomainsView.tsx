"use client";

import { useRef, useState, type FormEvent } from "react";
import { useAdminAuth } from "@/components/auth/AdminAuthProvider";
import { FormStatus, TextField } from "@/components/forms/fields";
import { readField, useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { ConfirmDialog, type PendingAction } from "@/components/panel/ConfirmDialog";
import { PageIntro } from "@/components/panel/PageIntro";
import { Pagination } from "@/components/panel/Pagination";
import { SearchField } from "@/components/panel/SearchField";
import { EmptyState, ErrorState, ListCard, LoadingRows, Notice } from "@/components/panel/states";
import { useAdminData } from "@/components/panel/useAdminData";
import { useDebouncedValue } from "@/components/panel/useDebouncedValue";
import { useInitialListParams, useListParamsInAddress } from "@/components/panel/useListParams";
import { useKeepPageInRange, usePage } from "@/components/panel/usePage";
import { BanIcon } from "@/components/ui/adminIcons";
import { buttonClass, cardClass } from "@/components/ui/styles";
import { PAGE_SIZE, blockDomain, listBlockedDomains, unblockDomain, type BlockedDomain } from "@/lib/admin";
import { formatDateTime } from "@/lib/format";
import { SEARCH_RULE, type ListParamRules } from "@/lib/listParams";

const LIST_RULES: ListParamRules<"q"> = { q: SEARCH_RULE };

type Field = "hostname" | "reason";
const FIELD_ORDER: readonly Field[] = ["hostname", "reason"];
// Keep in step with MAX_BLOCK_REASON_LENGTH in backend/app/models.py.
const MAX_REASON_LENGTH = 255;

function validate(formData: FormData): FieldErrors<Field> {
  const errors: FieldErrors<Field> = {};
  if (!readField(formData, "hostname")) errors.hostname = "Enter the domain to block, like spam-site.com.";
  const reason = readField(formData, "reason");
  if (!reason) errors.reason = "Say why, so other admins know.";
  else if (reason.length > MAX_REASON_LENGTH) errors.reason = `Use at most ${MAX_REASON_LENGTH} characters.`;
  return errors;
}

function unblockAction(blocked: BlockedDomain): PendingAction {
  return {
    title: `Unblock ${blocked.hostname}?`,
    description: <p>New links to this domain and its subdomains will be allowed again.</p>,
    confirmLabel: "Unblock domain",
    tone: "danger",
    run: async () => {
      await unblockDomain(blocked.id);
      return `Unblocked ${blocked.hostname}.`;
    },
  };
}

/** Domains refused as the destination of new links (ADR-023). Existing links are not changed. */
export function BlockedDomainsView() {
  const initial = useInitialListParams(LIST_RULES);
  const [search, setSearch] = useState(initial.values.q);
  const q = useDebouncedValue(search.trim());
  const [page, setPage] = usePage(q, initial.page);
  useListParamsInAddress({ q }, page, LIST_RULES);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, error, loading, reload } = useAdminData(`${q}:${page}`, () => listBlockedDomains({ q, page }));
  useKeepPageInRange(data, loading, page, setPage);

  let content;
  if (error) content = <ErrorState message={error} onRetry={reload} />;
  else if (!data) content = <LoadingRows label="Loading blocked domains" />;
  else if (data.items.length === 0)
    content = (
      <EmptyState
        icon={<BanIcon width={24} height={24} />}
        title={q === "" ? "No blocked domains" : "No blocked domains match"}
        text={q === "" ? "Domains you block appear here." : "Try another search."}
      />
    );
  else
    content = (
      <ul aria-busy={loading} className={`divide-y-2 divide-line-soft ${loading ? "opacity-60" : ""}`}>
        {data.items.map((blocked) => (
          <li key={blocked.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
            <div className="min-w-0">
              <p className="font-semibold break-all">{blocked.hostname}</p>
              <p className="mt-1 text-sm break-words">{blocked.reason}</p>
              <p className="mt-1 text-xs text-muted">
                Blocked by {blocked.created_by?.name ?? "a former admin"} on {formatDateTime(blocked.created_at)}
              </p>
            </div>
            <button type="button" onClick={() => setPending(unblockAction(blocked))} className={buttonClass("secondary", "sm")}>
              Unblock
            </button>
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <PageIntro>
        New links can&apos;t point to these domains or their subdomains. Links that already exist keep working: disable
        them on the Links page if needed.
      </PageIntro>
      <Notice message={notice} onDismiss={() => setNotice(null)} />

      <BlockDomainForm
        onBlocked={(blocked) => {
          setNotice(`Blocked ${blocked.hostname}.`);
          reload();
        }}
      />

      <div className="mb-6">
        <SearchField label="Search" value={search} onChange={setSearch} placeholder="Domain or reason" />
      </div>

      <ListCard title="Blocked domains" aside={data ? <p className="text-sm text-muted">{data.total.toLocaleString()} found</p> : null}>
        {content}
        {data && !error ? (
          <Pagination label="Blocked domain pages" page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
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

function BlockDomainForm({ onBlocked }: { onBlocked: (blocked: BlockedDomain) => void }) {
  const { handleAuthError } = useAdminAuth();
  const formRef = useRef<HTMLFormElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { errors, handleSubmit, handleChange } = useValidatedForm(validate, FIELD_ORDER, async (formData) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    try {
      const blocked = await blockDomain({ hostname: readField(formData, "hostname"), reason: readField(formData, "reason") });
      formRef.current?.reset();
      onBlocked(blocked);
    } catch (caught) {
      if (!handleAuthError(caught)) {
        setServerError(caught instanceof Error ? caught.message : "Couldn't block the domain.");
      }
    } finally {
      setSubmitting(false);
    }
  });

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    handleChange(event);
    if (serverError) setServerError(null);
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      onChange={onFormChange}
      aria-busy={submitting}
      aria-labelledby="block-domain-heading"
      className={`${cardClass} mb-6 p-5 shadow-hard-sm`}
    >
      <h2 id="block-domain-heading" className="font-display text-lg font-bold">
        Block a domain
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <TextField label="Domain" name="hostname" autoComplete="off" spellCheck={false} placeholder="spam-site.com" error={errors.hostname} />
        <TextField label="Reason" name="reason" autoComplete="off" maxLength={MAX_REASON_LENGTH} placeholder="Phishing reports" error={errors.reason} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <FormStatus tone="error" message={serverError} />
        <button type="submit" disabled={submitting} className={`${buttonClass("primary", "sm")} disabled:opacity-60`}>
          {submitting ? "Blocking..." : "Block domain"}
        </button>
      </div>
    </form>
  );
}
