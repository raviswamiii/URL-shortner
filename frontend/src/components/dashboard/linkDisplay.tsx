import type { ReactNode } from "react";
import type { ShortenedLink } from "@/lib/links";

/** Shared display pieces for the two link layouts, `LinkTable` (wide) and `LinkCard` (narrow). */

/** Host and the rest of a URL, for showing them at different weights. */
export function splitUrl(value: string): { host: string; rest: string } {
  try {
    const url = new URL(value);
    const rest = `${url.pathname}${url.search}${url.hash}`;
    return { host: url.host, rest: rest === "/" ? "" : rest };
  } catch {
    return { host: value, rest: "" };
  }
}

/** A link's tags as small lavender chips, or `empty` when it has none. */
export function TagList({ tags, empty }: { tags: ShortenedLink["tags"]; empty: ReactNode }) {
  if (tags.length === 0) return <>{empty}</>;
  return (
    <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <li key={tag} className="rounded-full bg-lavender px-2.5 py-0.5 text-xs font-semibold">
          #{tag}
        </li>
      ))}
    </ul>
  );
}
