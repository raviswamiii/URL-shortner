"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import {
  ChartIcon,
  CloseIcon,
  GlobeIcon,
  GridIcon,
  KeyIcon,
  LinkIcon,
  LogOutIcon,
  MenuIcon,
  PlusIcon,
  SlidersIcon,
  type IconProps,
} from "@/components/ui/icons";
import { Logo } from "@/components/ui/Logo";
import { buttonClass, iconButtonClass } from "@/components/ui/styles";
import { useDashboard } from "./DashboardContext";

/** The dashboard's pages, in menu order. Add a page here and under app/dashboard/ to grow it. */
export const DASHBOARD_PAGES = [
  { href: "/dashboard", label: "Shorten", icon: PlusIcon },
  { href: "/dashboard/overview", label: "Overview", icon: GridIcon },
  { href: "/dashboard/links", label: "Links", icon: LinkIcon },
  { href: "/dashboard/analytics", label: "Analytics", icon: ChartIcon },
  { href: "/dashboard/domains", label: "Domains", icon: GlobeIcon },
  { href: "/dashboard/api-keys", label: "API keys", icon: KeyIcon },
  { href: "/dashboard/settings", label: "Settings", icon: SlidersIcon },
] as const satisfies readonly { href: string; label: string; icon: ComponentType<IconProps> }[];

/** The menu entry for the current dashboard page. */
export function useCurrentDashboardPage() {
  const pathname = usePathname();
  return DASHBOARD_PAGES.find((page) => page.href === pathname) ?? DASHBOARD_PAGES[0];
}

/** The page links, shared by the sidebar and the phone menu. `onNavigate` lets the menu close. */
function DashboardPageList({ onNavigate }: { onNavigate?: () => void }) {
  const current = useCurrentDashboardPage();
  return (
    <ul className="space-y-1.5">
      {DASHBOARD_PAGES.map((page) => {
        const isCurrent = page.href === current.href;
        const Icon = page.icon;
        return (
          <li key={page.href}>
            <Link
              href={page.href}
              onClick={onNavigate}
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
  );
}

/** The signed-in account and the log out button, shared by the sidebar and the phone menu. */
function DashboardAccount({ className = "" }: { className?: string }) {
  const { user, logout } = useDashboard();
  const initial = user.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className={`rounded-2xl border-2 border-line bg-lavender p-3 shadow-hard-sm ${className}`}>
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
  );
}

/** Desktop sidebar: logo, page menu, and the signed-in account with log out at the bottom. */
export function DashboardSidebar() {
  return (
    <aside className="hidden border-r-2 border-line bg-surface xl:sticky xl:top-0 xl:flex xl:h-dvh xl:flex-col xl:px-5 xl:py-6">
      <Logo />
      <p className="mt-2 text-xs text-muted">Your link workspace</p>

      <nav aria-label="Dashboard" className="mt-10">
        <p className="mb-3 px-3 text-xs font-semibold tracking-wide text-muted uppercase">Menu</p>
        <DashboardPageList />
      </nav>

      <DashboardAccount className="mt-auto" />
    </aside>
  );
}

const MOBILE_MENU_ID = "dashboard-menu";

/**
 * Phone and tablet version of the sidebar: a menu button for the top bar that drops a panel with
 * the pages and the account under the bar, like the site's own mobile menu. Its parent (the
 * sticky top bar) must be positioned, as the panel is placed below it.
 */
export function DashboardMobileMenu() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <div className="xl:hidden">
      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        title={open ? "Close menu" : "Menu"}
        aria-expanded={open}
        aria-controls={MOBILE_MENU_ID}
        onClick={() => setOpen((isOpen) => !isOpen)}
        className={iconButtonClass}
      >
        {open ? <CloseIcon width={18} height={18} /> : <MenuIcon width={18} height={18} />}
      </button>

      {open ? (
        <div
          id={MOBILE_MENU_ID}
          className="absolute inset-x-0 top-full max-h-[calc(100dvh-4.25rem)] overflow-y-auto border-b-2 border-line bg-background px-4 pt-3 pb-5 shadow-hard sm:px-6"
        >
          <nav aria-label="Dashboard">
            <DashboardPageList onNavigate={() => setOpen(false)} />
          </nav>
          <DashboardAccount className="mt-4" />
        </div>
      ) : null}
    </div>
  );
}
