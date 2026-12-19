import type { Metadata } from "next";
import { BlockedDomainsView } from "@/components/blocked-domains/BlockedDomainsView";

export const metadata: Metadata = { title: "Blocked domains" };

// PanelShell shows this page only after the client-side session check, so Next.js can't
// prerender it to validate instant navigation. Skip that dev-only check.
export const instant = false;

export default function BlockedDomainsPage() {
  return <BlockedDomainsView />;
}
