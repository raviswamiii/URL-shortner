import { ShortenView } from "@/components/dashboard/ShortenView";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

// The dashboard layout shows a "checking your session" screen instead of this page until the
// browser confirms the sign-in, so Next.js can't validate instant navigation for it.
export const instant = false;

export const metadata = {
  ...createPageMetadata({
    title: "Shorten a link",
    description: `Create ${siteConfig.name} short links with your own alias, tags and expiration date.`,
    path: "/dashboard",
  }),
  robots: { index: false },
};

/** The dashboard's first page: shorten a link. Sign-in and sign-up land here. */
export default function DashboardShortenPage() {
  return <ShortenView />;
}
