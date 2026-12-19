import type { PendingAction } from "@/components/panel/ConfirmDialog";
import {
  blockUser,
  changeRole,
  deleteUser,
  removeUserDomain,
  resetTwoFactor,
  revokeUserApiKey,
  unblockUser,
  type AdminApiKey,
  type AdminDomain,
  type AdminUser,
  type AssignableRole,
  type SetupCode,
} from "@/lib/admin";

function Email({ user }: { user: AdminUser }) {
  return <strong className="break-all text-foreground">{user.email}</strong>;
}

export function blockUserAction(user: AdminUser): PendingAction {
  return {
    title: "Block this account?",
    description: (
      <>
        <p>
          <Email user={user} /> won&apos;t be able to sign in, any open session stops working at once, and the
          account&apos;s short links stop redirecting.
        </p>
        <p>Nothing is deleted. You can unblock the account later.</p>
      </>
    ),
    confirmLabel: "Block account",
    tone: "danger",
    run: async () => {
      await blockUser(user.id);
      return `Blocked ${user.email}.`;
    },
  };
}

export function unblockUserAction(user: AdminUser): PendingAction {
  return {
    title: "Unblock this account?",
    description: (
      <p>
        <Email user={user} /> can sign in again, and its links redirect again unless they are disabled or expired.
      </p>
    ),
    confirmLabel: "Unblock account",
    tone: "primary",
    run: async () => {
      await unblockUser(user.id);
      return `Unblocked ${user.email}.`;
    },
  };
}

export function deleteUserAction(user: AdminUser): PendingAction {
  return {
    title: "Delete this account?",
    description: (
      <>
        <p>
          <Email user={user} /> can no longer sign in, its sessions end and its short links stop redirecting.
        </p>
        <p>
          The record stays so the activity log and link history keep their references, but the panel can&apos;t
          restore it.
        </p>
      </>
    ),
    confirmLabel: "Delete account",
    tone: "danger",
    confirmText: user.email,
    run: async (typed) => {
      await deleteUser(user.id, typed);
      return `Deleted ${user.email}.`;
    },
  };
}

export function removeDomainAction(user: AdminUser, domain: AdminDomain): PendingAction {
  const links = domain.link_count === 1 ? "its 1 short link" : `its ${domain.link_count.toLocaleString()} short links`;
  return {
    title: "Remove this domain?",
    description: (
      <>
        <p>
          <strong className="break-all text-foreground">{domain.hostname}</strong> is removed from <Email user={user} />
          {domain.link_count > 0 ? <>, and {links} are deleted and stop redirecting at once.</> : "."}
        </p>
        <p>The owner can add the domain again later, but deleted links don&apos;t come back.</p>
      </>
    ),
    confirmLabel: "Remove domain",
    tone: "danger",
    run: async () => {
      await removeUserDomain(user.id, domain.id);
      return `Removed ${domain.hostname}.`;
    },
  };
}

export function revokeApiKeyAction(user: AdminUser, apiKey: AdminApiKey): PendingAction {
  return {
    title: "Revoke this API key?",
    description: (
      <>
        <p>
          The key <strong className="break-words text-foreground">{apiKey.name}</strong> of <Email user={user} /> stops
          working at once. Anything that uses it gets refused.
        </p>
        <p>The owner can create a new key from their dashboard.</p>
      </>
    ),
    confirmLabel: "Revoke key",
    tone: "danger",
    run: async () => {
      await revokeUserApiKey(user.id, apiKey.id);
      return `Revoked ${apiKey.name}.`;
    },
  };
}

/** `twoFactorEnabled` (from the signed-in admin's account) says whether a new admin needs a 2FA setup code. */
export function changeRoleAction(user: AdminUser, role: AssignableRole, twoFactorEnabled: boolean): PendingAction {
  const promote = role === "admin";
  return {
    title: promote ? "Make this account an admin?" : "Remove admin access?",
    description: promote ? (
      <>
        <p>
          <Email user={user} /> will be able to block and delete user accounts, moderate links and handle contact
          messages. Every change they make is recorded in the activity log.
        </p>
        {twoFactorEnabled ? (
          <p>
            Before they can open the panel they need two-factor authentication: use &quot;New 2FA setup code&quot; next
            to their name afterwards and give them the code.
          </p>
        ) : null}
      </>
    ) : (
      <p>
        <Email user={user} /> becomes a regular user. The panel stops working for them on their next request.
      </p>
    ),
    confirmLabel: promote ? "Make admin" : "Remove admin",
    tone: promote ? "primary" : "danger",
    run: async () => {
      await changeRole(user.id, role);
      return promote ? `${user.email} is now an admin.` : `${user.email} is no longer an admin.`;
    },
  };
}

/** Super admins only: turn off an admin's 2FA and show a new setup code (`onIssued`). */
export function resetTwoFactorAction(user: AdminUser, onIssued: (code: SetupCode) => void): PendingAction {
  return {
    title: "Issue a new 2FA setup code?",
    description: (
      <>
        <p>
          Two-factor authentication is turned off for <Email user={user} /> and their recovery codes stop working.
          Any session they have open loses panel access at once.
        </p>
        <p>You get a one-time setup code to give them, so they can set up their authenticator app again.</p>
      </>
    ),
    confirmLabel: "Reset and issue code",
    tone: "danger",
    run: async () => {
      onIssued(await resetTwoFactor(user.id));
      return `Issued a new 2FA setup code for ${user.email}.`;
    },
  };
}
