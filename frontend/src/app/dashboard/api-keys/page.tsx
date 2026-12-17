import { ApiKeysView } from "@/components/apiKeys/ApiKeysView";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

// The dashboard layout shows a "checking your session" screen instead of this page until the
// browser confirms the sign-in, so Next.js can't validate instant navigation for it.
export const instant = false;

export const metadata = {
  ...createPageMetadata({
    title: "API keys",
    description: `Create and revoke keys for the ${siteConfig.name} API.`,
    path: "/dashboard/api-keys",
  }),
  robots: { index: false },
};

export default function DashboardApiKeysPage() {
  return <ApiKeysView />;
}
