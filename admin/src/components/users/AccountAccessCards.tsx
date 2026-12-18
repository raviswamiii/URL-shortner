"use client";

import type { PendingAction } from "@/components/panel/ConfirmDialog";
import { EmptyState, ErrorState, ListCard, LoadingRows } from "@/components/panel/states";
import { GlobeIcon, KeyIcon } from "@/components/ui/icons";
import { StatusPill } from "@/components/ui/StatusPill";
import { buttonClass } from "@/components/ui/styles";
import type { AdminApiKey, AdminDomain, AdminUser } from "@/lib/admin";
import { formatDate, formatDateTime } from "@/lib/format";
import { removeDomainAction, revokeApiKeyAction } from "./userActions";

/** What `useAdminData` returns for a list. */
type ListState<T> = { data: T[] | null; error: string | null; loading: boolean; reload: () => void };

type CardProps<T> = {
  user: AdminUser;
  state: ListState<T>;
  /** False when the viewer may not change this account (see moderationBlocker). */
  canChange: boolean;
  onAction: (action: PendingAction) => void;
};

/** The account's branded domains, with Remove (which also deletes the domain's links). */
export function UserDomainsCard({ user, state, canChange, onAction }: CardProps<AdminDomain>) {
  let content;
  if (state.error) content = <ErrorState message={state.error} onRetry={state.reload} />;
  else if (!state.data) content = <LoadingRows label="Loading this account's domains" rows={2} />;
  else if (state.data.length === 0)
    content = (
      <EmptyState icon={<GlobeIcon width={24} height={24} />} title="No domains" text="This account hasn't connected a domain." />
    );
  else
    content = (
      <ul aria-busy={state.loading} className={`divide-y-2 divide-line-soft ${state.loading ? "opacity-60" : ""}`}>
        {state.data.map((domain) => (
          <li key={domain.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-6">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-sm font-semibold break-all">{domain.hostname}</p>
              <p className="mt-1 text-xs text-muted">
                Added {formatDate(domain.created_at)} ·{" "}
                {domain.link_count === 1 ? "1 link" : `${domain.link_count.toLocaleString()} links`}
              </p>
              {domain.status === "pending" && domain.last_check_error ? (
                <p className="mt-1 text-xs break-words text-muted">Last check: {domain.last_check_error}</p>
              ) : null}
              {domain.root_redirect_url ? (
                <p className="mt-1 text-xs break-all text-muted">
                  Root goes to <span className="font-mono text-foreground">{domain.root_redirect_url}</span>
                </p>
              ) : null}
              {domain.not_found_redirect_url ? (
                <p className="mt-1 text-xs break-all text-muted">
                  Unknown links go to <span className="font-mono text-foreground">{domain.not_found_redirect_url}</span>
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <StatusPill tone={domain.status === "verified" ? "positive" : "neutral"}>
                {domain.status === "verified" ? "Verified" : "Pending"}
              </StatusPill>
              {canChange ? (
                <button
                  type="button"
                  onClick={() => onAction(removeDomainAction(user, domain))}
                  className={buttonClass("danger", "sm")}
                >
                  Remove
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    );
  return <ListCard title="Branded domains">{content}</ListCard>;
}

/** The account's live API keys: name, access and first characters only, never the key. */
export function UserApiKeysCard({ user, state, canChange, onAction }: CardProps<AdminApiKey>) {
  let content;
  if (state.error) content = <ErrorState message={state.error} onRetry={state.reload} />;
  else if (!state.data) content = <LoadingRows label="Loading this account's API keys" rows={2} />;
  else if (state.data.length === 0)
    content = (
      <EmptyState icon={<KeyIcon width={24} height={24} />} title="No API keys" text="This account has no live API keys." />
    );
  else
    content = (
      <ul aria-busy={state.loading} className={`divide-y-2 divide-line-soft ${state.loading ? "opacity-60" : ""}`}>
        {state.data.map((apiKey) => (
          <li key={apiKey.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-6">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold break-words">
                {apiKey.name} <span className="font-mono font-normal text-muted">{apiKey.prefix}…</span>
              </p>
              <p className="mt-1 text-xs text-muted">
                Created {formatDate(apiKey.created_at)} ·{" "}
                {apiKey.last_used_at ? `Last used ${formatDateTime(apiKey.last_used_at)}` : "Never used"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <StatusPill tone={apiKey.access === "full" ? "attention" : "neutral"}>
                {apiKey.access === "full" ? "Full access" : "Read only"}
              </StatusPill>
              {canChange ? (
                <button
                  type="button"
                  onClick={() => onAction(revokeApiKeyAction(user, apiKey))}
                  className={buttonClass("danger", "sm")}
                >
                  Revoke
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    );
  return <ListCard title="API keys">{content}</ListCard>;
}
