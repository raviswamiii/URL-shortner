import { StatusPill } from "@/components/ui/StatusPill";
import type { AccountState, EffectiveLinkStatus } from "@/lib/admin";
import type { Role } from "@/lib/auth";
import { ACCOUNT_STATES, LINK_STATUSES, ROLE_LABELS } from "@/lib/format";

export function AccountStatePill({ state }: { state: AccountState }) {
  const { label, tone } = ACCOUNT_STATES[state];
  return <StatusPill tone={tone}>{label}</StatusPill>;
}

export function LinkStatusPill({ status }: { status: EffectiveLinkStatus }) {
  const { label, tone } = LINK_STATUSES[status];
  return <StatusPill tone={tone}>{label}</StatusPill>;
}

/** Shown for admin roles only; a plain user needs no badge. */
export function RoleBadge({ role }: { role: Role }) {
  if (role === "user") return null;
  return (
    <span className="inline-block rounded-2xl border-2 border-line bg-surface px-2.5 py-0.5 text-xs font-bold">
      {ROLE_LABELS[role]}
    </span>
  );
}
