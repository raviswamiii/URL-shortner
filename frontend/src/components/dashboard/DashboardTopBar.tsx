"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LogOutIcon, SearchIcon } from "@/components/ui/icons";
import { LogoMark } from "@/components/ui/Logo";
import { iconButtonClass } from "@/components/ui/styles";
import { siteConfig } from "@/config/site";
import type { AuthUser } from "@/lib/auth";
import { DashboardSectionTabs, type DashboardSectionId } from "./DashboardNav";

type DashboardTopBarProps = {
  user: AuthUser;
  activeSection: DashboardSectionId;
  search: string;
  onSearchChange: (value: string) => void;
  /** Enter in the search box: show the results. */
  onSearchSubmit: () => void;
  onLogout: () => void;
};

/** Sticky top bar: link search, theme switch, the signed-in user and log out. */
export function DashboardTopBar({
  user,
  activeSection,
  search,
  onSearchChange,
  onSearchSubmit,
  onLogout,
}: DashboardTopBarProps) {
  const initial = user.name.trim().charAt(0).toUpperCase() || "?";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearchSubmit();
  }

  return (
    <header className="sticky top-0 z-30 border-b-2 border-line bg-background/90 backdrop-blur-md">
      <div className="flex h-[4.25rem] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label={`${siteConfig.name} home`} className="shrink-0 rounded-xl lg:hidden">
          <LogoMark />
        </Link>
        <h1 className="sr-only font-display text-xl font-bold lg:not-sr-only lg:shrink-0">Dashboard</h1>

        <form role="search" onSubmit={handleSubmit} className="relative min-w-0 flex-1 lg:ml-6 lg:max-w-md">
          <label htmlFor="dashboard-search" className="sr-only">
            Search your links
          </label>
          <SearchIcon
            width={18}
            height={18}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
          />
          <input
            id="dashboard-search"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search links by alias or URL"
            maxLength={200}
            className="h-11 w-full rounded-xl border-2 border-line bg-surface pr-3 pl-10 text-sm text-foreground placeholder:text-muted transition-shadow focus:shadow-hard-sm"
          />
        </form>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <div className="hidden items-center gap-2.5 rounded-xl border-2 border-line bg-surface py-1 pr-3 pl-1 sm:flex">
            <span
              aria-hidden="true"
              className="grid size-8 place-items-center rounded-lg border-2 border-line bg-accent font-display text-sm font-bold text-accent-contrast"
            >
              {initial}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block max-w-[9rem] truncate text-sm font-semibold">{user.name}</span>
              <span className="hidden max-w-[11rem] truncate text-xs text-muted md:block" title={user.email}>
                {user.email}
              </span>
            </span>
          </div>
          <button type="button" onClick={onLogout} aria-label="Log out" title="Log out" className={iconButtonClass}>
            <LogOutIcon width={18} height={18} />
          </button>
        </div>
      </div>
      <DashboardSectionTabs active={activeSection} />
    </header>
  );
}
