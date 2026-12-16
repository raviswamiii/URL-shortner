import { SettingsView } from "@/components/dashboard/SettingsView";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

// The dashboard layout shows a "checking your session" screen instead of this page until the
// browser confirms the sign-in, so Next.js can't validate instant navigation for it.
export const instant = false;

export const metadata = {
  ...createPageMetadata({
    title: "Settings",
    description: `Account settings for your ${siteConfig.name} short links, such as their default expiration.`,
    path: "/dashboard/settings",
  }),
  robots: { index: false },
};

export default function DashboardSettingsPage() {
  return <SettingsView />;
}
