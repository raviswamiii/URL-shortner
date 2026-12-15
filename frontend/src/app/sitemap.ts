import type { MetadataRoute } from "next";
import { footerNav } from "@/config/navigation";
import { siteConfig } from "@/config/site";

/**
 * Public pages for search engines: the home page plus every page linked from the footer.
 * Log in and Sign up are left out on purpose; they aren't useful search results.
 * `lastModified` is omitted because reading the current date would make the sitemap dynamic.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", ...footerNav.flatMap((group) => group.links.map((link) => link.href))];
  return [...new Set(paths)].map((path) => ({ url: new URL(path, siteConfig.url).toString() }));
}
