"use client";

import type { ShortenedLink } from "@/lib/links";
import { LinkCard } from "./LinkCard";
import { LinkTable } from "./LinkTable";

export type LinkActions = {
  onEdit: (link: ShortenedLink) => void;
  onDelete: (link: ShortenedLink) => void;
};

export type LinkListProps = LinkActions & {
  links: ShortenedLink[];
  /** Id of a link created a moment ago, highlighted so it is easy to spot. */
  newLinkId: number | null;
  /** True while the next page or filter loads: the links stay, dimmed. */
  busy: boolean;
};

/** Props of one link in either layout. */
export type LinkItemProps = LinkActions & { link: ShortenedLink; isNew: boolean };

/**
 * The saved links, laid out for the space the links card has. Needs an `@container` ancestor (the
 * card): narrower than 56rem (phones, tablets, small laptops beside the sidebar) it shows a card
 * per link; from 56rem a table. Both are rendered and one is hidden with a container query, which
 * keeps each layout plain instead of restyling one markup both ways.
 */
export function LinkList({ links, newLinkId, busy, onEdit, onDelete }: LinkListProps) {
  return (
    <div aria-busy={busy} className={`transition-opacity ${busy ? "opacity-60" : ""}`}>
      <ul className="space-y-4 bg-background p-3 sm:p-4 @4xl:hidden">
        {links.map((link) => (
          <li key={link.id}>
            <LinkCard link={link} isNew={link.id === newLinkId} onEdit={onEdit} onDelete={onDelete} />
          </li>
        ))}
      </ul>
      <div className="hidden @4xl:block">
        <LinkTable links={links} newLinkId={newLinkId} onEdit={onEdit} onDelete={onDelete} />
      </div>
    </div>
  );
}
