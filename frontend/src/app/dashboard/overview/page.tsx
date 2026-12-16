import { OverviewView } from "@/components/dashboard/OverviewView";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

// The dashboard layout shows a "checking your session" screen instead of this page until the
// browser confirms the sign-in, so Next.js can't validate instant navigation for it.
export const instant = false;

export const metadata = {
  ...createPageMetadata({
    title: "Overview",
    description: `How many of your ${siteConfig.name} short links are active, expiring or expired.`,
    path: "/dashboard/overview",
  }),
  robots: { index: false },
};

export default function DashboardOverviewPage() {
  return <OverviewView />;
}
