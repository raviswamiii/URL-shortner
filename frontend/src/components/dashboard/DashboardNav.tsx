"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import { GridIcon, LinkIcon, LogOutIcon, PlusIcon, SlidersIcon, type IconProps } from "@/components/ui/icons";
import { Logo } from "@/components/ui/Logo";
import { buttonClass } from "@/components/ui/styles";
import { useDashboard } from "./DashboardContext";

/** The dashboard's pages, in menu order. Add a page here and under app/dashboard/ to grow it. */
export const DASHBOARD_PAGES = [
  { href: "/dashboard", label: "Shorten", icon: PlusIcon },
  { href: "/dashboard/overview", label: "Overview", icon: GridIcon },
  { href: "/dashboard/links", label: "Links", icon: LinkIcon },
  { href: "/dashboard/settings", label: "Settings", icon: SlidersIcon },
] as const satisfies readonly { href: string; label: string; icon: ComponentType<IconProps> }[];

/** The menu entry for the current dashboard page. */
export function useCurrentDashboardPage() {
  const pathname = usePathname();
  return DASHBOARD_PAGES.find((page) => page.href === pathname) ?? DASHBOARD_PAGES[0];
}

/** Desktop sidebar: logo, page menu, and the signed-in account with log out at the bottom. */
export function DashboardSidebar() {
  const current = useCurrentDashboardPage();
  const { user, logout } = useDashboard();
  const initial = user.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <aside className="hidden border-r-2 border-line bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:px-5 lg:py-6">
      <Logo />
      <p className="mt-2 text-xs text-muted">Your link workspace</p>

      <nav aria-label="Dashboard" className="mt-10">
        <p className="mb-3 px-3 text-xs font-semibold tracking-wide text-muted uppercase">Menu</p>
        <ul className="space-y-1.5">
          {DASHBOARD_PAGES.map((page) => {
            const isCurrent = page.href === current.href;
            const Icon = page.icon;
            return (
              <li key={page.href}>
                <Link
                  href={page.href}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
                    isCurrent
                      ? "border-line bg-accent text-accent-contrast shadow-hard-sm"
                      : "border-transparent text-muted hover:bg-lavender-soft hover:text-foreground"
                  }`}
                >
                  <Icon width={18} height={18} />
                  {page.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto rounded-2xl border-2 border-line bg-lavender p-3 shadow-hard-sm">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-xl border-2 border-line bg-accent font-display text-lg font-bold text-accent-contrast"
          >
            {initial}
          </span>
          <div className="min-w-0">
            <p className="text-[0.6875rem] font-semibold tracking-wide text-muted uppercase">Signed in as</p>
            <p className="truncate text-sm font-bold">{user.name}</p>
            <p className="truncate text-xs text-muted" title={user.email}>
              {user.email}
            </p>
          </div>
        </div>
        <button type="button" onClick={() => void logout()} className={`${buttonClass("secondary", "sm")} mt-3 w-full`}>
          <LogOutIcon width={16} height={16} />
          Log out
        </button>
      </div>
    </aside>
  );
}

/** Phone and tablet version of the menu: a row of chips under the top bar. */
export function DashboardPageTabs() {
  const current = useCurrentDashboardPage();
  return (
    // The row swipes sideways when the chips don't fit; its scrollbar is hidden to keep it clean.
    <nav
      aria-label="Dashboard"
      className="flex gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none] sm:px-6 lg:hidden [&::-webkit-scrollbar]:hidden"
    >
      {DASHBOARD_PAGES.map((page) => {
        const isCurrent = page.href === current.href;
        const Icon = page.icon;
        return (
          <Link
            key={page.href}
            href={page.href}
            aria-current={isCurrent ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border-2 border-line px-3 py-1.5 text-sm font-semibold transition-colors ${
              isCurrent ? "bg-accent text-accent-contrast" : "bg-surface text-foreground"
            }`}
          >
            <Icon width={15} height={15} />
            {page.label}
          </Link>
        );
      })}
    </nav>
  );
}
