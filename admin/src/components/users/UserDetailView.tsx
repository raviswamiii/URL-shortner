"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useAdminAccount } from "@/components/auth/AdminAuthProvider";
import { SelectField } from "@/components/forms/fields";
import { LinkList } from "@/components/links/LinkList";
import { ConfirmDialog, type PendingAction } from "@/components/panel/ConfirmDialog";
import { Pagination } from "@/components/panel/Pagination";
import { AccountStatePill, RoleBadge } from "@/components/panel/pills";
import { StatTile } from "@/components/panel/StatTile";
import { EmptyState, ErrorState, ListCard, LoadingRows, Notice } from "@/components/panel/states";
import { useAdminData } from "@/components/panel/useAdminData";
import { useInitialListParams, useListParamsInAddress } from "@/components/panel/useListParams";
import { useKeepPageInRange, usePage } from "@/components/panel/usePage";
import { UsersIcon } from "@/components/ui/adminIcons";
import { ChevronLeftIcon, LinkIcon } from "@/components/ui/icons";
import { buttonClass, cardClass, textLinkClass } from "@/components/ui/styles";
import {
  PAGE_SIZE,
  getUser,
  listUserApiKeys,
  listUserDomains,
  listUserLinks,
  type AdminUserDetail,
  type LinkStatusFilter,
} from "@/lib/admin";
import { formatDate } from "@/lib/format";
import type { ListParamRules } from "@/lib/listParams";
import { moderationBlocker, roleChangeBlocker } from "@/lib/permissions";
import { UserApiKeysCard, UserDomainsCard } from "./AccountAccessCards";
import { UserModerationButtons } from "./UserModerationButtons";
import { changeRoleAction } from "./userActions";

const LINK_STATUS_OPTIONS = [
  { value: "all", label: "All links" },
  { value: "active", label: "Redirecting" },
  { value: "expired", label: "Expired" },
  { value: "disabled", label: "Disabled" },
  { value: "owner_unavailable", label: "Owner unavailable" },
  { value: "deleted", label: "Deleted" },
];

// The account's link list keeps its status filter and page in the address, like the list pages.
const LINK_LIST_RULES: ListParamRules<"links"> = {
  links: { fallback: "all", options: LINK_STATUS_OPTIONS.map((option) => option.value) },
};

function BackLink() {
  return (
    <Link href="/users" className={`${textLinkClass} text-sm`}>
      <ChevronLeftIcon width={16} height={16} />
      All accounts
    </Link>
  );
}

/** One account: its details, moderation and role actions, and all of its links. */
export function UserDetailView({ id }: { id: string }) {
  const userId = Number(id);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return (
      <>
        <BackLink />
        <ListCard title="Account">
          <EmptyState
            icon={<UsersIcon width={24} height={24} />}
            title="No such account"
            text="The address doesn't point to an account. Go back to the list and pick one."
          />
        </ListCard>
      </>
    );
  }
  return <UserDetail userId={userId} />;
}

function UserDetail({ userId }: { userId: number }) {
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const initial = useInitialListParams(LINK_LIST_RULES);
  const [linkStatus, setLinkStatus] = useState(initial.values.links as LinkStatusFilter);
  const [page, setPage] = usePage(linkStatus, initial.page);
  useListParamsInAddress({ links: linkStatus }, page, LINK_LIST_RULES);

  const account = useAdminData(`user:${userId}`, () => getUser(userId));
  const links = useAdminData(`user-links:${userId}:${linkStatus}:${page}`, () =>
    listUserLinks(userId, { status: linkStatus, page }),
  );
  useKeepPageInRange(links.data, links.loading, page, setPage);
  const domains = useAdminData(`user-domains:${userId}`, () => listUserDomains(userId));
  const apiKeys = useAdminData(`user-keys:${userId}`, () => listUserApiKeys(userId));
  const viewer = useAdminAccount();
  // Removing a domain or revoking a key follows the same rules as blocking the account.
  const canChangeAccess = account.data ? moderationBlocker(viewer, account.data) === null : false;

  function handleDone(message: string) {
    setPending(null);
    setNotice(message);
    account.reload();
    links.reload();
    domains.reload();
    apiKeys.reload();
  }

  let linksContent;
  if (links.error) linksContent = <ErrorState message={links.error} onRetry={links.reload} />;
  else if (!links.data) linksContent = <LoadingRows label="Loading this account's links" />;
  else if (links.data.items.length === 0)
    linksContent = (
      <EmptyState
        icon={<LinkIcon width={24} height={24} />}
        title={linkStatus === "all" ? "No links" : "No links with this status"}
        text={linkStatus === "all" ? "This account hasn't made any short links." : "Pick another status to see more."}
      />
    );
  else
    linksContent = (
      <div aria-busy={links.loading} className={links.loading ? "opacity-60" : ""}>
        <LinkList links={links.data.items} showOwner={false} onAction={setPending} />
      </div>
    );

  return (
    <>
      <div className="mb-4">
        <BackLink />
      </div>
      <Notice message={notice} onDismiss={() => setNotice(null)} />

      {account.data ? (
        <AccountCard user={account.data} onAction={setPending} />
      ) : (
        <ListCard title="Account">
          {account.error ? (
            <ErrorState message={account.error} onRetry={account.reload} />
          ) : (
            <LoadingRows label="Loading the account" rows={2} />
          )}
        </ListCard>
      )}

      {account.data ? (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <StatTile label="Links" value={account.data.links.total} />
          <StatTile label="Active" value={account.data.links.active} />
          <StatTile label="Expired" value={account.data.links.expired} />
          <StatTile label="Disabled" value={account.data.links.disabled} attention />
          <StatTile label="Deleted" value={account.data.links.deleted} />
        </div>
      ) : null}

      {account.data ? (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <UserDomainsCard user={account.data} state={domains} canChange={canChangeAccess} onAction={setPending} />
          <UserApiKeysCard user={account.data} state={apiKeys} canChange={canChangeAccess} onAction={setPending} />
        </div>
      ) : null}

      <div className="mt-6">
        <ListCard
          title="Links"
          aside={
            <SelectField
              className="w-full sm:w-56 [&>button]:mt-0"
              label="Show"
              name="link-status"
              options={LINK_STATUS_OPTIONS}
              value={linkStatus}
              onChange={(value) => setLinkStatus(value as LinkStatusFilter)}
            />
          }
        >
          {linksContent}
          {links.data && !links.error ? (
            <Pagination
              label="Link pages"
              page={page}
              pageSize={PAGE_SIZE}
              total={links.data.total}
              onPageChange={setPage}
            />
          ) : null}
        </ListCard>
      </div>

      <ConfirmDialog action={pending} onClose={() => setPending(null)} onDone={handleDone} />
    </>
  );
}

function AccountCard({ user, onAction }: { user: AdminUserDetail; onAction: (action: PendingAction) => void }) {
  const viewer = useAdminAccount();
  const moderationNote = moderationBlocker(viewer, user);
  const canChangeRole = roleChangeBlocker(viewer, user) === null;

  return (
    <section aria-label="Account details" className={`${cardClass} p-5 shadow-hard sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-bold break-words">{user.name}</h2>
          <p className="break-all text-muted">{user.email}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <AccountStatePill state={user.state} />
            <RoleBadge role={user.role} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canChangeRole ? (
            user.role === "user" ? (
              <button type="button" onClick={() => onAction(changeRoleAction(user, "admin", viewer.two_factor_enabled))} className={buttonClass("primary", "sm")}>
                Make admin
              </button>
            ) : (
              <button type="button" onClick={() => onAction(changeRoleAction(user, "user", viewer.two_factor_enabled))} className={buttonClass("secondary", "sm")}>
                Remove admin
              </button>
            )
          ) : null}
          <UserModerationButtons user={user} onAction={onAction} />
        </div>
      </div>

      <dl className="mt-6 grid gap-4 border-t-2 border-line-soft pt-5 sm:grid-cols-2 xl:grid-cols-4">
        <Detail label="Joined">{formatDate(user.created_at)}</Detail>
        <Detail label="Account ID">{user.id}</Detail>
        <Detail label="New links expire">
          {user.default_expiry_days === null ? "Never (default)" : `After ${user.default_expiry_days} days`}
        </Detail>
        {user.blocked_at ? <Detail label="Blocked on">{formatDate(user.blocked_at)}</Detail> : null}
        {user.deleted_at ? <Detail label="Deleted on">{formatDate(user.deleted_at)}</Detail> : null}
        {user.must_change_password ? <Detail label="Password">Temporary: must be changed at next sign-in</Detail> : null}
      </dl>

      {moderationNote && user.state !== "deleted" ? <p className="mt-5 text-sm text-muted">{moderationNote}</p> : null}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 text-sm font-semibold">{children}</dd>
    </div>
  );
}
