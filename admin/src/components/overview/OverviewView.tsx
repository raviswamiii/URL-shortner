"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { PageIntro } from "@/components/panel/PageIntro";
import { LinkStatusPill } from "@/components/panel/pills";
import { StatTile } from "@/components/panel/StatTile";
import { ErrorState, ListCard, LoadingRows } from "@/components/panel/states";
import { useAdminData } from "@/components/panel/useAdminData";
import { UserRow } from "@/components/users/UserRow";
import { textLinkClass } from "@/components/ui/styles";
import { getStats } from "@/lib/admin";
import { formatDate } from "@/lib/format";

/** Counts across the platform and the newest accounts and links. */
export function OverviewView() {
  const { data, error, reload } = useAdminData("stats", getStats);

  if (!data) {
    return (
      <ListCard title="Overview">
        {error ? <ErrorState message={error} onRetry={reload} /> : <LoadingRows label="Loading the overview" />}
      </ListCard>
    );
  }

  const { users, links, messages } = data;

  return (
    <>
      <PageIntro>Accounts, links and contact messages across SHRTO9, as of now.</PageIntro>

      <div className="space-y-8">
        <StatGroup title="Accounts">
          <StatTile label="All accounts" value={users.total} href="/users" />
          <StatTile label="Active" value={users.active} />
          <StatTile label="Blocked" value={users.blocked} attention />
          <StatTile label="Deleted" value={users.deleted} />
          <StatTile label="Admins" value={users.admins} />
        </StatGroup>

        <StatGroup title="Links">
          <StatTile label="All links" value={links.total} href="/links" />
          <StatTile label="Redirecting" value={links.active} />
          <StatTile label="Expired" value={links.expired} />
          <StatTile label="Disabled" value={links.disabled} attention />
          <StatTile label="Owner unavailable" value={links.owner_unavailable} attention />
          <StatTile label="Deleted" value={links.deleted} />
        </StatGroup>

        <StatGroup title="Contact messages">
          <StatTile label="Waiting for a reply" value={messages.open} attention href="/messages" />
          <StatTile label="All messages" value={messages.total} />
        </StatGroup>

        <div className="grid gap-6 2xl:grid-cols-2">
          <ListCard
            title="Newest accounts"
            aside={
              <Link href="/users" className={`${textLinkClass} text-sm`}>
                All accounts
              </Link>
            }
          >
            {data.recent_users.length > 0 ? (
              <ul className="divide-y-2 divide-line-soft">
                {data.recent_users.map((user) => (
                  <UserRow key={user.id} user={user} />
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-muted">No accounts yet.</p>
            )}
          </ListCard>

          <ListCard
            title="Newest links"
            aside={
              <Link href="/links" className={`${textLinkClass} text-sm`}>
                All links
              </Link>
            }
          >
            {data.recent_links.length > 0 ? (
              <ul className="divide-y-2 divide-line-soft">
                {data.recent_links.map((link) => (
                  <li key={link.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-sm font-semibold">{link.short_url}</p>
                      <p className="truncate text-sm text-muted" title={link.url}>
                        {link.url}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-muted">{formatDate(link.created_at)}</span>
                      <LinkStatusPill status={link.effective_status} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-muted">No links yet.</p>
            )}
          </ListCard>
        </div>
      </div>
    </>
  );
}

function StatGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-3 font-display text-lg font-bold">{title}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">{children}</div>
    </section>
  );
}
