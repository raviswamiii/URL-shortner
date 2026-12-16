"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LogOutIcon, SearchIcon } from "@/components/ui/icons";
import { LogoMark } from "@/components/ui/Logo";
import { iconButtonClass } from "@/components/ui/styles";
import { siteConfig } from "@/config/site";
import { useDashboard } from "./DashboardContext";
import { DashboardPageTabs, useCurrentDashboardPage } from "./DashboardNav";

const LINKS_PAGE = "/dashboard/links";

/**
 * Sticky top bar: the page title, link search and the theme switch. On phones and tablets, where
 * the sidebar is hidden, it also carries the account initial, log out and the page chips.
 */
export function DashboardTopBar() {
  const router = useRouter();
  const pathname = usePathname();
  const current = useCurrentDashboardPage();
  const { user, search, setSearch, updateFilters, logout } = useDashboard();
  const initial = user.name.trim().charAt(0).toUpperCase() || "?";

  // Enter applies the search at once and opens the links page, where the results are.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateFilters({ q: search });
    if (pathname !== LINKS_PAGE) router.push(LINKS_PAGE);
  }

  return (
    <header className="sticky top-0 z-30 border-b-2 border-line bg-background/90 backdrop-blur-md">
      <div className="flex h-[4.25rem] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label={`${siteConfig.name} home`} className="shrink-0 rounded-xl lg:hidden">
          <LogoMark />
        </Link>
        <h1 className="sr-only font-display text-xl font-bold lg:not-sr-only lg:shrink-0">{current.label}</h1>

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
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search links by alias or URL"
            maxLength={200}
            className="h-11 w-full rounded-xl border-2 border-line bg-surface pr-3 pl-10 text-sm text-foreground placeholder:text-muted transition-shadow focus:shadow-hard-sm"
          />
        </form>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <span
            aria-hidden="true"
            title={user.email}
            className="hidden size-10 place-items-center rounded-xl border-2 border-line bg-accent font-display font-bold text-accent-contrast sm:grid lg:hidden"
          >
            {initial}
          </span>
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Log out"
            title="Log out"
            className={`${iconButtonClass} lg:hidden`}
          >
            <LogOutIcon width={18} height={18} />
          </button>
        </div>
      </div>
      <DashboardPageTabs />
    </header>
  );
}
