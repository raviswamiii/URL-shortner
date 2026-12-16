"use client";

import Link from "next/link";
import { useEffect, useState, type ComponentType } from "react";
import { ArrowRightIcon, GridIcon, LinkIcon, PlusIcon, SlidersIcon, type IconProps } from "@/components/ui/icons";
import { Logo } from "@/components/ui/Logo";

/** The dashboard's sections, top to bottom. Each id is the id of its section element. */
export const DASHBOARD_SECTIONS = [
  { id: "shorten", label: "Shorten", icon: PlusIcon },
  { id: "overview", label: "Overview", icon: GridIcon },
  { id: "links", label: "Links", icon: LinkIcon },
  { id: "settings", label: "Settings", icon: SlidersIcon },
] as const satisfies readonly { id: string; label: string; icon: ComponentType<IconProps> }[];

export type DashboardSectionId = (typeof DASHBOARD_SECTIONS)[number]["id"];

/** Share of the viewport height, from the top, that a section has to pass to count as current. */
const ACTIVE_LINE = 0.35;

/** The section currently being read, for highlighting it in the menus. */
export function useActiveSection(): DashboardSectionId {
  const [active, setActive] = useState<DashboardSectionId>(DASHBOARD_SECTIONS[0].id);

  useEffect(() => {
    let frame = 0;
    function update() {
      frame = 0;
      const line = window.innerHeight * ACTIVE_LINE;
      let current: DashboardSectionId = DASHBOARD_SECTIONS[0].id;
      for (const section of DASHBOARD_SECTIONS) {
        const element = document.getElementById(section.id);
        if (element && element.getBoundingClientRect().top <= line) current = section.id;
      }
      // The last section may be too short to reach the line; at the bottom of the page it is current.
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      if (atBottom) current = DASHBOARD_SECTIONS[DASHBOARD_SECTIONS.length - 1].id;
      setActive(current);
    }
    function schedule() {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    }
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return active;
}

/** Desktop sidebar: logo, section menu, a pointer to the guide and a way back to the website. */
export function DashboardSidebar({ active }: { active: DashboardSectionId }) {
  return (
    <aside className="hidden border-r-2 border-line bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:px-5 lg:py-6">
      <Logo />
      <p className="mt-2 text-xs text-muted">Your link workspace</p>

      <nav aria-label="Dashboard sections" className="mt-10">
        <p className="mb-3 px-3 text-xs font-semibold tracking-wide text-muted uppercase">Menu</p>
        <ul className="space-y-1.5">
          {DASHBOARD_SECTIONS.map((section) => {
            const isActive = section.id === active;
            const Icon = section.icon;
            return (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  aria-current={isActive ? "true" : undefined}
                  className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? "border-line bg-accent text-accent-contrast shadow-hard-sm"
                      : "border-transparent text-muted hover:bg-lavender-soft hover:text-foreground"
                  }`}
                >
                  <Icon width={18} height={18} />
                  {section.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto space-y-4">
        <div className="rounded-2xl border-2 border-line bg-lavender p-4 shadow-hard-sm">
          <p className="font-display text-base font-bold">Make links your own</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">Aliases, tags and end dates, step by step.</p>
          <Link
            href="/how-it-works"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold underline decoration-2 underline-offset-4 hover:decoration-accent"
          >
            How it works
            <ArrowRightIcon width={14} height={14} />
          </Link>
        </div>
        <Link
          href="/"
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-muted transition-colors hover:text-foreground"
        >
          <ArrowRightIcon width={16} height={16} className="rotate-180" />
          Back to website
        </Link>
      </div>
    </aside>
  );
}

/** Phone and tablet version of the section menu: a row of chips under the top bar. */
export function DashboardSectionTabs({ active }: { active: DashboardSectionId }) {
  return (
    <nav aria-label="Dashboard sections" className="flex gap-2 overflow-x-auto px-4 pb-3 sm:px-6 lg:hidden">
      {DASHBOARD_SECTIONS.map((section) => {
        const isActive = section.id === active;
        const Icon = section.icon;
        return (
          <a
            key={section.id}
            href={`#${section.id}`}
            aria-current={isActive ? "true" : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border-2 border-line px-3 py-1.5 text-sm font-semibold transition-colors ${
              isActive ? "bg-accent text-accent-contrast" : "bg-surface text-foreground"
            }`}
          >
            <Icon width={15} height={15} />
            {section.label}
          </a>
        );
      })}
    </nav>
  );
}
