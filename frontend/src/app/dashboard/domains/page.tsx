import { DomainsView } from "@/components/domains/DomainsView";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

// The dashboard layout shows a "checking your session" screen instead of this page until the
// browser confirms the sign-in, so Next.js can't validate instant navigation for it.
export const instant = false;

export const metadata = {
  ...createPageMetadata({
    title: "Domains",
    description: `Connect your own domains to ${siteConfig.name} and publish short links on them.`,
    path: "/dashboard/domains",
  }),
  robots: { index: false },
};

export default function DashboardDomainsPage() {
  return <DomainsView />;
}
