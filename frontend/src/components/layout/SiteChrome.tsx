"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

/** Top-level routes that bring their own app layout (sidebar and top bar) instead of the site's. */
const APP_SEGMENTS = new Set(["dashboard"]);

/** Renders the site navbar or footer everywhere except on app routes such as /dashboard. */
export function SiteChrome({ children }: { children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  return segment !== null && APP_SEGMENTS.has(segment) ? null : children;
}
