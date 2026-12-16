import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { PageHeader } from "@/components/shared/PageHeader";
import { highlightClass } from "@/components/ui/styles";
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

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        eyebrow="Dashboard"
        title={
          <>
            Your{" "}
            <span className={highlightClass}>short links</span>
          </>
        }
        description="Create links with your own aliases, tags and expiration dates, then search, edit or delete them any time."
      />
      <DashboardClient />
    </>
  );
}
