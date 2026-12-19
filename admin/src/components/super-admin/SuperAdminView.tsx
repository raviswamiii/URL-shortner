"use client";

import { useState } from "react";
import { useAdminAccount } from "@/components/auth/AdminAuthProvider";
import { ConfirmDialog, type PendingAction } from "@/components/panel/ConfirmDialog";
import { PageIntro } from "@/components/panel/PageIntro";
import { SearchField } from "@/components/panel/SearchField";
import { EmptyState, ErrorState, ListCard, LoadingRows, Notice } from "@/components/panel/states";
import { useAdminData } from "@/components/panel/useAdminData";
import { useDebouncedValue } from "@/components/panel/useDebouncedValue";
import { UserRow } from "@/components/users/UserRow";
import { changeRoleAction, resetTwoFactorAction } from "@/components/users/userActions";
import { ShieldIcon, UsersIcon } from "@/components/ui/adminIcons";
import { PlusIcon } from "@/components/ui/icons";
import { buttonClass, cardClass } from "@/components/ui/styles";
import { listAdmins, listUsers, type AdminUser, type CreatedAdmin } from "@/lib/admin";
import { roleChangeBlocker } from "@/lib/permissions";
import { CreateAdminDialog } from "./CreateAdminDialog";
import { SetupCodeDialog, type IssuedSetupCode } from "./SetupCodeDialog";
import { TemporaryPasswordDialog } from "./TemporaryPasswordDialog";

/** Admin accounts and roles. Only super admins see this page; the backend refuses everyone else. */
export function SuperAdminView() {
  const viewer = useAdminAccount();
  if (viewer.role !== "super_admin") {
    return (
      <ListCard title="Super admin">
        <EmptyState
          icon={<ShieldIcon width={24} height={24} />}
          title="Super admins only"
          text="Managing admin accounts and roles needs a super admin. Ask the platform owner if you need a change."
        />
      </ListCard>
    );
  }
  return <SuperAdminPanel />;
}

function SuperAdminPanel() {
  const twoFactorEnabled = useAdminAccount().two_factor_enabled;
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedAdmin | null>(null);
  const [issued, setIssued] = useState<IssuedSetupCode | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const admins = useAdminData(`admins:${reloadKey}`, listAdmins);

  function handleDone(message: string) {
    setPending(null);
    setNotice(message);
    setReloadKey((key) => key + 1);
  }

  return (
    <>
      <PageIntro
        actions={
          <button type="button" onClick={() => setCreating(true)} className={buttonClass("primary", "sm")}>
            <PlusIcon width={16} height={16} />
            Create admin
          </button>
        }
      >
        Create admin accounts, and promote or demote between user and admin. Every change is recorded in the activity
        log.
      </PageIntro>
      <Notice message={notice} onDismiss={() => setNotice(null)} />

      <div className="space-y-6">
        <ListCard
          title="Admin accounts"
          aside={admins.data ? <p className="text-sm text-muted">{admins.data.length} {admins.data.length === 1 ? "account" : "accounts"}</p> : null}
        >
          {admins.error ? (
            <ErrorState message={admins.error} onRetry={admins.reload} />
          ) : !admins.data ? (
            <LoadingRows label="Loading admin accounts" rows={3} />
          ) : (
            <ul aria-busy={admins.loading} className={`divide-y-2 divide-line-soft ${admins.loading ? "opacity-60" : ""}`}>
              {admins.data.map((admin) => (
                <UserRow
                  key={admin.id}
                  user={admin}
                  actions={<AdminRoleAction admin={admin} onAction={setPending} onIssued={setIssued} />}
                />

              ))}
            </ul>
          )}
        </ListCard>

        <PromoteUser reloadKey={reloadKey} onAction={setPending} />

        <section aria-label="Super admin access" className={`${cardClass} p-5 shadow-hard-sm sm:p-6`}>
          <h2 className="font-display text-lg font-bold">Super admin access</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            No one can grant, remove, block or delete super admin access from the panel. The platform owner manages it
            on the server:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-xl border-2 border-line bg-lavender p-3 font-mono text-xs">
            {"python -m app.cli grant-super-admin <email>\npython -m app.cli revoke-super-admin <email>"}
            {twoFactorEnabled ? "\npython -m app.cli issue-2fa-code <email>" : null}
          </pre>
        </section>
      </div>

      <ConfirmDialog action={pending} onClose={() => setPending(null)} onDone={handleDone} />
      <CreateAdminDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(result) => {
          setCreating(false);
          setCreated(result);
          setNotice(`Created the admin account ${result.user.email}.`);
          setReloadKey((key) => key + 1);
        }}
      />
      <TemporaryPasswordDialog created={created} onClose={() => setCreated(null)} />
      <SetupCodeDialog issued={issued} onClose={() => setIssued(null)} />
    </>
  );
}

function AdminRoleAction({
  admin,
  onAction,
  onIssued,
}: {
  admin: AdminUser;
  onAction: (action: PendingAction) => void;
  onIssued: (issued: IssuedSetupCode) => void;
}) {
  const viewer = useAdminAccount();
  if (admin.id === viewer.id) return <p className="text-sm text-muted">You</p>;
  if (admin.role === "super_admin") return <p className="text-sm text-muted">Server command only</p>;
  const blocker = roleChangeBlocker(viewer, admin);
  if (blocker) return <p className="text-sm text-muted">{blocker}</p>;
  const reset = resetTwoFactorAction(admin, (code) => onIssued({ ...code, email: admin.email }));
  return (
    <div className="flex flex-wrap gap-2">
      {viewer.two_factor_enabled ? (
        <button type="button" onClick={() => onAction(reset)} className={buttonClass("secondary", "sm")}>
          New 2FA setup code
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => onAction(changeRoleAction(admin, "user", viewer.two_factor_enabled))}
        className={buttonClass("secondary", "sm")}
      >
        Remove admin
      </button>
    </div>
  );
}

/** Finds an active user account by name or email and offers to make it an admin. */
function PromoteUser({ reloadKey, onAction }: { reloadKey: number; onAction: (action: PendingAction) => void }) {
  const twoFactorEnabled = useAdminAccount().two_factor_enabled;
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim());
  const results = useAdminData(`promote:${q}:${reloadKey}`, () =>
    q ? listUsers({ q, role: "user", state: "active", sort: "name", page: 1 }) : Promise.resolve(null),
  );

  let content;
  if (!q) content = <p className="px-5 py-6 text-sm text-muted">Search by name or email to find the account to promote.</p>;
  else if (results.error) content = <ErrorState message={results.error} onRetry={results.reload} />;
  else if (!results.data || results.loading) content = <LoadingRows label="Searching accounts" rows={2} />;
  else if (results.data.items.length === 0)
    content = (
      <EmptyState
        icon={<UsersIcon width={24} height={24} />}
        title="No active user accounts match"
        text="Only active accounts with the user role can be promoted. Unblock an account first if needed."
      />
    );
  else
    content = (
      <ul className="divide-y-2 divide-line-soft">
        {results.data.items.map((user) => (
          <UserRow
            key={user.id}
            user={user}
            actions={
              <button type="button" onClick={() => onAction(changeRoleAction(user, "admin", twoFactorEnabled))} className={buttonClass("primary", "sm")}>
                Make admin
              </button>
            }
          />
        ))}
      </ul>
    );

  return (
    <ListCard title="Promote a user">
      <div className="border-b-2 border-line-soft px-5 py-4">
        <SearchField label="Find an account" value={search} onChange={setSearch} placeholder="Name or email" />
      </div>
      {content}
    </ListCard>
  );
}
