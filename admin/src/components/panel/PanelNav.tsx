"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { useAdminAccount, useAdminAuth } from "@/components/auth/AdminAuthProvider";
import { ActivityIcon, BanIcon, InboxIcon, ShieldIcon, UsersIcon } from "@/components/ui/adminIcons";
import { CloseIcon, GridIcon, KeyIcon, LinkIcon, LogOutIcon, MenuIcon, type IconProps } from "@/components/ui/icons";
import { Logo } from "@/components/ui/Logo";
import { buttonClass, iconButtonClass } from "@/components/ui/styles";
import { roleLabel } from "@/lib/format";

type PanelPage = {
  href: string;
  label: string;
  icon: ComponentType<IconProps>;
  superAdminOnly?: boolean;
};

/** The panel's pages, in menu order. */
export const PANEL_PAGES: readonly PanelPage[] = [
  { href: "/", label: "Overview", icon: GridIcon },
  { href: "/users", label: "Users", icon: UsersIcon },
  { href: "/links", label: "Links", icon: LinkIcon },
  { href: "/messages", label: "Messages", icon: InboxIcon },
  { href: "/blocked-domains", label: "Blocked domains", icon: BanIcon },
  { href: "/activity", label: "Activity log", icon: ActivityIcon },
  { href: "/super-admin", label: "Super admin", icon: ShieldIcon, superAdminOnly: true },
];

/** The menu entry for the current page; sub-pages such as /users/12 belong to their section. */
export function useCurrentPanelPage(): PanelPage {
  const pathname = usePathname();
  return (
    PANEL_PAGES.find((page) => page.href === pathname) ??
    PANEL_PAGES.find((page) => page.href !== "/" && pathname.startsWith(`${page.href}/`)) ??
    PANEL_PAGES[0]
  );
}

function PanelPageList({ onNavigate }: { onNavigate?: () => void }) {
  const account = useAdminAccount();
  const current = useCurrentPanelPage();
  const pages = PANEL_PAGES.filter((page) => !page.superAdminOnly || account.role === "super_admin");

  return (
    <ul className="space-y-1.5">
      {pages.map((page) => {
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

function PanelAccount({ className = "", onNavigate }: { className?: string; onNavigate?: () => void }) {
  const router = useRouter();
  const account = useAdminAccount();
  const { signOut } = useAdminAuth();
  const initial = account.name.trim().charAt(0).toUpperCase() || "?";

  async function logOut() {
    await signOut();
    router.replace("/login");
  }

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
          <p className="text-[0.6875rem] font-semibold tracking-wide text-muted uppercase">{roleLabel(account.role)}</p>
          <p className="truncate text-sm font-bold">{account.name}</p>
          <p className="truncate text-xs text-muted" title={account.email}>
            {account.email}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link href="/change-password" onClick={onNavigate} className={`${buttonClass("secondary", "sm")} px-2`}>
          <KeyIcon width={16} height={16} />
          Password
        </Link>
        <button type="button" onClick={() => void logOut()} className={`${buttonClass("secondary", "sm")} px-2`}>
          <LogOutIcon width={16} height={16} />
          Log out
        </button>
        {account.two_factor_enabled ? (
          <Link
            href="/two-factor/recovery-codes"
            onClick={onNavigate}
            className={`${buttonClass("secondary", "sm")} col-span-2 px-2`}
          >
            <ShieldIcon width={16} height={16} />
            Recovery codes
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/** Desktop sidebar: logo, page menu, and the signed-in admin at the bottom. */
export function PanelSidebar() {
  return (
    <aside className="hidden border-r-2 border-line bg-surface xl:sticky xl:top-0 xl:flex xl:h-dvh xl:flex-col xl:px-5 xl:py-6">
      <Logo />
      <p className="mt-2 text-xs text-muted">Moderation and accounts</p>
      <nav aria-label="Admin panel" className="mt-10">
        <p className="mb-3 px-3 text-xs font-semibold tracking-wide text-muted uppercase">Menu</p>
        <PanelPageList />
      </nav>
      <PanelAccount className="mt-auto" />
    </aside>
  );
}

const MOBILE_MENU_ID = "panel-menu";

/** Phone and tablet menu: drops the pages and the account under the sticky top bar. */
export function PanelMobileMenu() {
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
          <nav aria-label="Admin panel">
            <PanelPageList onNavigate={() => setOpen(false)} />
          </nav>
          <PanelAccount className="mt-4" onNavigate={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}
