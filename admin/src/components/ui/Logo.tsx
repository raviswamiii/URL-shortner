import Link from "next/link";
import { siteConfig } from "@/config/site";
import { LinkIcon } from "./icons";

/** Brand mark: a chain-link glyph in an outlined lime tile (same as the customer site). */
export function LogoMark() {
  return (
    <span className="inline-flex size-9 items-center justify-center rounded-[10px] border-2 border-line bg-accent text-accent-contrast shadow-hard-sm">
      <LinkIcon width={18} height={18} strokeWidth={2.5} />
    </span>
  );
}

/** Logo linking to the panel's overview, with an "Admin" tag so it can't be mistaken for the customer site. */
export function Logo() {
  return (
    <Link href="/" aria-label={`${siteConfig.productName} overview`} className="inline-flex items-center gap-2.5 rounded-xl">
      <LogoMark />
      <span className="font-display text-xl font-extrabold tracking-tight">{siteConfig.name}</span>
      <span className="rounded-full border-2 border-line bg-pink px-2 py-0.5 text-[0.6875rem] font-bold tracking-wide text-accent-contrast uppercase">
        Admin
      </span>
    </Link>
  );
}
