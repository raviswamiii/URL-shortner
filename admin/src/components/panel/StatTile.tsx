import Link from "next/link";
import { cardHoverClass } from "@/components/ui/styles";

type StatTileProps = {
  label: string;
  value: number;
  /** Pink tile when the number needs someone's attention (open messages, blocked accounts). */
  attention?: boolean;
  href?: string;
};

/** One number with its label. With `href`, the tile opens the matching list. */
export function StatTile({ label, value, attention = false, href }: StatTileProps) {
  const tint = attention && value > 0 ? "bg-pink/45 dark:bg-pink/15" : "bg-surface";
  const body = (
    <>
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-2 font-display text-3xl font-bold tabular-nums">{value.toLocaleString()}</p>
    </>
  );
  const className = `block rounded-2xl border-2 border-line p-4 shadow-hard-sm ${tint}`;
  if (!href) return <div className={className}>{body}</div>;
  return (
    <Link href={href} className={`${className} ${cardHoverClass}`}>
      {body}
    </Link>
  );
}
