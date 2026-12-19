import type { StatusTone } from "@/components/ui/StatusPill";
import type { AccountState, AdminLink, EffectiveLinkStatus } from "./admin";
import type { Role } from "./auth";

/** "17 Dec 2026" in the visitor's locale, or a dash for no date. */
export function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/** Date and time, for the activity log and messages. */
export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const ROLE_LABELS: Record<Role, string> = {
  user: "User",
  admin: "Admin",
  super_admin: "Super admin",
};

export function roleLabel(role: string): string {
  return ROLE_LABELS[role as Role] ?? role;
}

type Described = { label: string; tone: StatusTone };

export const ACCOUNT_STATES: Record<AccountState, Described> = {
  active: { label: "Active", tone: "positive" },
  blocked: { label: "Blocked", tone: "attention" },
  deleted: { label: "Deleted", tone: "neutral" },
};

export const LINK_STATUSES: Record<EffectiveLinkStatus, Described> = {
  active: { label: "Redirecting", tone: "positive" },
  expired: { label: "Expired", tone: "neutral" },
  disabled: { label: "Disabled", tone: "attention" },
  deleted: { label: "Deleted", tone: "neutral" },
  owner_unavailable: { label: "Owner unavailable", tone: "attention" },
};

/** Why a link that is fine on its own still doesn't redirect, or null when nothing needs explaining. */
export function ownerStopReason(link: AdminLink): string | null {
  if (link.effective_status !== "owner_unavailable" || !link.owner) return null;
  return link.owner.deleted
    ? "Stopped because the owner's account was deleted."
    : "Stopped because the owner's account is blocked.";
}

/** Labels for the activity log. Keep in step with `AuditAction` in backend/app/admin/audit.py. */
export const ACTION_LABELS: Record<string, string> = {
  "user.block": "Blocked account",
  "user.unblock": "Unblocked account",
  "user.delete": "Deleted account",
  "user.role": "Changed role",
  "admin.create": "Created admin",
  "admin.password_change": "Changed own password",
  "link.disable": "Disabled link",
  "link.enable": "Enabled link",
  "link.delete": "Deleted link",
  "message.handle": "Marked message handled",
  "message.reopen": "Reopened message",
  "message.delete": "Deleted message",
  "super_admin.grant": "Granted super admin",
  "super_admin.revoke": "Removed super admin",
  "domain.remove": "Removed domain",
  "api_key.revoke": "Revoked API key",
  "clicks.purge": "Deleted old clicks",
  "login_limits.clear": "Cleared login limits",
  "blocked_domain.add": "Blocked domain",
  "blocked_domain.remove": "Unblocked domain",
  "admin.2fa_code_issued": "Issued 2FA setup code",
  "admin.2fa_enabled": "Turned on 2FA",
  "admin.2fa_reset": "Reset 2FA",
  "admin.2fa_recovery_code_used": "Used a 2FA recovery code",
  "admin.2fa_recovery_codes_regenerated": "Replaced 2FA recovery codes",
  "totp_key.rotate": "Rotated 2FA encryption key",
};

export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

/** "1 click", "12 clicks", "1,204 clicks". */
export function formatClicks(count: number): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "click" : "clicks"}`;
}
