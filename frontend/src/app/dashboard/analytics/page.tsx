import { Suspense } from "react";
import { AnalyticsSkeleton } from "@/components/analytics/AnalyticsStates";
import { AnalyticsView } from "@/components/analytics/AnalyticsView";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

// The dashboard layout shows a "checking your session" screen instead of this page until the
// browser confirms the sign-in, so Next.js can't validate instant navigation for it.
export const instant = false;

export const metadata = {
  ...createPageMetadata({
    title: "Analytics",
    description: `Clicks over time, referrers, locations, devices and busiest hours for your ${siteConfig.name} short links.`,
    path: "/dashboard/analytics",
  }),
  robots: { index: false },
};

export default function DashboardAnalyticsPage() {
  // The view reads `?link=` from the address, which needs a Suspense boundary.
  return (
    <Suspense fallback={<AnalyticsSkeleton />}>
      <AnalyticsView />
    </Suspense>
  );
}
