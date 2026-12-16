import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { PageHeader } from "@/components/shared/PageHeader";
import { highlightClass } from "@/components/ui/styles";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = {
  ...createPageMetadata({
    title: "Dashboard",
    description: `Create and view your saved ${siteConfig.name} short links.`,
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
        description="Create new short links tied to your account and copy any link you've saved."
      />
      <DashboardClient />
    </>
  );
}
