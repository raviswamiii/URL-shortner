import Link from "next/link";
import { siteConfig } from "@/config/site";
import { LinkIcon } from "./icons";

/** Brand mark: a chain-link glyph in an outlined lime tile. */
export function LogoMark() {
  return (
    <span className="inline-flex size-9 items-center justify-center rounded-[10px] border-2 border-line bg-accent text-accent-contrast shadow-hard-sm">
      <LinkIcon width={18} height={18} strokeWidth={2.5} />
    </span>
  );
}

/** Logo linking to the home page. The wordmark inherits the surrounding text color. */
export function Logo() {
  return (
    <Link
      href="/"
      aria-label={`${siteConfig.name} home`}
      className="inline-flex items-center gap-2.5 rounded-xl"
    >
      <LogoMark />
      <span className="font-display text-xl font-extrabold tracking-tight">{siteConfig.name}</span>
    </Link>
  );
}
