/**
 * Admin app configuration. The admin panel is a separate Next.js app (ADR-014) that talks to the
 * same FastAPI backend and uses the same session cookie as the customer site.
 */
export const siteConfig = {
  name: "SHRTO9",
  productName: "SHRTO9 Admin",
  /**
   * Address the admin app is served from. The backend's CORS_ORIGINS must list it, or every
   * credentialed request from the panel is refused.
   */
  url: process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3001",
  /** Base URL of the FastAPI backend. Use the same host name as the customer site in dev so the cookie is shared. */
  apiUrl: (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/+$/, ""),
} as const;
