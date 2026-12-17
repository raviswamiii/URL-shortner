"use client";

import Link from "next/link";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LogoMark } from "@/components/ui/Logo";
import { siteConfig } from "@/config/site";
import { PanelMobileMenu, useCurrentPanelPage } from "./PanelNav";

/** Sticky top bar with the page title and theme switch; on smaller screens also the menu button. */
export function PanelTopBar() {
  const current = useCurrentPanelPage();
  return (
    <header className="sticky top-0 z-30 border-b-2 border-line bg-background/90 backdrop-blur-md">
      <div className="flex h-[4.25rem] items-center gap-3 px-4 sm:px-6 xl:px-8">
        <Link href="/" aria-label={`${siteConfig.productName} overview`} className="shrink-0 rounded-xl xl:hidden">
          <LogoMark />
        </Link>
        <h1 className="min-w-0 truncate font-display text-xl font-bold">{current.label}</h1>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <PanelMobileMenu />
        </div>
      </div>
    </header>
  );
}
