import type { Metadata } from "next";
import { LinksView } from "@/components/links/LinksView";

export const metadata: Metadata = { title: "Links" };

// PanelShell shows this page only after the client-side session check, so Next.js can't
// prerender it to validate instant navigation. Skip that dev-only check.
export const instant = false;

export default function LinksPage() {
  return <LinksView />;
}
