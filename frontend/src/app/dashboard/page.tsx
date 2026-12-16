import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = {
  ...createPageMetadata({
    title: "Dashboard",
    description: `Create, search, edit and organize your saved ${siteConfig.name} short links.`,
    path: "/dashboard",
  }),
  robots: { index: false },
};

/** The dashboard brings its own sidebar and top bar; the site navbar and footer are hidden here. */
export default function DashboardPage() {
  return <DashboardClient />;
}
