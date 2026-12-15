import { cacheLife } from "next/cache";
import Link from "next/link";
import { footerNav } from "@/config/navigation";
import { siteConfig } from "@/config/site";
import { ArrowUpIcon } from "@/components/ui/icons";
import { Logo } from "@/components/ui/Logo";
import { containerClass } from "@/components/ui/styles";

/**
 * Cache Components forbids reading the current time during prerendering.
 * The year changes once a year, so a long-lived cache entry is the documented pattern.
 */
async function getCurrentYear() {
  "use cache";
  cacheLife("max");
  return new Date().getFullYear();
}

export async function Footer() {
  const year = await getCurrentYear();

  return (
    <footer className="border-t-2 border-line bg-footer text-footer-foreground">
      <div className={`${containerClass} py-14`}>
        <div className="grid grid-cols-2 gap-10 md:grid-cols-[2fr_1fr_1fr_1fr]">
          {/* Brand block spans the full row on phones; the link groups sit two per row below it. */}
          <div className="col-span-2 max-w-sm md:col-span-1">
            <Logo />
            <p className="mt-4 text-sm leading-relaxed text-footer-muted">
              {siteConfig.description}
            </p>
          </div>

          {footerNav.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-footer-muted">
                {group.title}
              </h2>
              <ul className="mt-4 space-y-3">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-sm font-medium underline-offset-4 transition-colors hover:text-accent hover:underline"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-footer-muted/30 pt-6 text-sm text-footer-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {siteConfig.name}. All rights reserved.
          </p>
          {/* No element has id="top", so browsers scroll to the top of the page (HTML spec). */}
          <a
            href="#top"
            className="inline-flex items-center gap-1.5 font-medium transition-colors hover:text-footer-foreground"
          >
            Back to top
            <ArrowUpIcon width={16} height={16} />
          </a>
        </div>
      </div>
    </footer>
  );
}
