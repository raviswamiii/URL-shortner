import type { ComponentType } from "react";
import { CheckIcon, ClockIcon, CloseIcon, LinkIcon, type IconProps } from "@/components/ui/icons";
import type { LinkStatusFilter, LinkSummary } from "@/lib/links";

type Tile = {
  view: LinkStatusFilter;
  label: string;
  hint: string;
  icon: ComponentType<IconProps>;
  /** Fill of the icon tile and the share pill. */
  tint: string;
  count: (summary: LinkSummary) => number;
};

const TILES: Tile[] = [
  {
    view: "all",
    label: "Total links",
    hint: "Everything you've saved",
    icon: LinkIcon,
    tint: "bg-lavender text-foreground",
    count: (s) => s.total,
  },
  {
    view: "active",
    label: "Active links",
    hint: "Redirecting right now",
    icon: CheckIcon,
    tint: "bg-accent text-accent-contrast",
    count: (s) => s.active,
  },
  {
    view: "expiring",
    label: "Expiring soon",
    hint: "Stop within 7 days",
    icon: ClockIcon,
    tint: "bg-lavender text-foreground",
    count: (s) => s.expiring_soon,
  },
  {
    view: "expired",
    label: "Expired",
    hint: "No longer redirecting",
    icon: CloseIcon,
    tint: "bg-pink text-accent-contrast",
    count: (s) => s.expired,
  },
];

/** "83% of links"; nothing for the total, or before there are links to compare against. */
function shareLabel(tile: Tile, summary: LinkSummary | null): string | null {
  if (!summary || tile.view === "all" || summary.total === 0) return null;
  return `${Math.round((tile.count(summary) / summary.total) * 100)}% of links`;
}

type DashboardStatsProps = {
  /** Null while loading or when the overview couldn't load; tiles then show a dash. */
  summary: LinkSummary | null;
  current: LinkStatusFilter;
  onSelect: (view: LinkStatusFilter) => void;
};

/**
 * Overview cards that double as the status filter: each shows a count and, pressed, narrows the
 * links table to those links. The pressed card sinks into its shadow and gets a lime outline.
 */
export function DashboardStats({ summary, current, onSelect }: DashboardStatsProps) {
  return (
    <div role="group" aria-label="Show links by status" className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
      {TILES.map((tile) => {
        const pressed = tile.view === current;
        const share = shareLabel(tile, summary);
        const Icon = tile.icon;
        return (
          <button
            key={tile.view}
            type="button"
            aria-pressed={pressed}
            onClick={() => onSelect(tile.view)}
            className={`flex min-w-0 flex-col rounded-2xl border-2 border-line bg-surface p-4 text-left transition-[translate,box-shadow] duration-150 sm:p-5 ${
              pressed
                ? "translate-x-1 translate-y-1 shadow-none ring-4 ring-accent/70"
                : "shadow-hard hover:-translate-y-0.5 hover:shadow-hard-lg"
            }`}
          >
            <span className="flex items-start justify-between gap-2">
              <span className="text-sm font-semibold">{tile.label}</span>
              <span
                aria-hidden="true"
                className={`grid size-9 shrink-0 place-items-center rounded-xl border-2 border-line ${tile.tint}`}
              >
                <Icon width={16} height={16} strokeWidth={2.5} />
              </span>
            </span>
            <span className="mt-2 block font-display text-4xl leading-none font-bold tracking-tight tabular-nums sm:text-[2.75rem]">
              {summary ? tile.count(summary) : "–"}
            </span>
            <span className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
              {share ? (
                <span className={`rounded-full border-2 border-line px-2 py-0.5 font-bold ${tile.tint}`}>
                  {share}
                </span>
              ) : null}
              {tile.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}
