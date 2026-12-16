/**
 * Global site configuration: the single source of truth for the application's name, description and URL.
 *
 * Import `siteConfig` from "@/config/site" wherever these values are needed.
 * Never hard-code the name elsewhere, so a rename only requires changing this file.
 */
export const siteConfig = {
  name: "SHRTO9",
  description: "Shorten long URLs into short, shareable links.",
  /**
   * Public address the site is served from. Used for canonical links, the sitemap and social previews.
   * Set NEXT_PUBLIC_SITE_URL in each deployed environment; the fallback only suits local development.
   */
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  /**
   * Base URL of the FastAPI backend used for auth and link endpoints.
   * Keep localhost aligned with NEXT_PUBLIC_SITE_URL in dev so SameSite=Lax cookies work.
   */
  apiUrl: (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/+$/, ""),
} as const;
