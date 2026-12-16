import { LinksView } from "@/components/dashboard/LinksView";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

// The dashboard layout shows a "checking your session" screen instead of this page until the
// browser confirms the sign-in, so Next.js can't validate instant navigation for it.
export const instant = false;

export const metadata = {
  ...createPageMetadata({
    title: "Links",
    description: `Search, filter, edit and delete your saved ${siteConfig.name} short links.`,
    path: "/dashboard/links",
  }),
  robots: { index: false },
};

export default function DashboardLinksPage() {
  return <LinksView />;
}
