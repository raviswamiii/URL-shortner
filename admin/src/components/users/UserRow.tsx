import Link from "next/link";
import type { ReactNode } from "react";
import { AccountStatePill, RoleBadge } from "@/components/panel/pills";
import type { AdminUser } from "@/lib/admin";
import { formatDate } from "@/lib/format";

/** One account in a list: name and email (opening its page), role, state, link count and join date. */
export function UserRow({ user, actions }: { user: AdminUser; actions?: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:gap-6">
      <div className="min-w-0 flex-1">
        <Link
          href={`/users/${user.id}`}
          className="font-semibold underline decoration-line-soft decoration-2 underline-offset-4 hover:decoration-accent"
        >
          {user.name}
        </Link>
        <p className="truncate text-sm text-muted" title={user.email}>
          {user.email}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 lg:w-48">
        <AccountStatePill state={user.state} />
        <RoleBadge role={user.role} />
      </div>
      <p className="text-sm text-muted lg:w-40">
        {user.link_count.toLocaleString()} {user.link_count === 1 ? "link" : "links"} · {formatDate(user.created_at)}
      </p>
      {actions ? <div className="lg:min-w-44 lg:text-right">{actions}</div> : null}
    </li>
  );
}
