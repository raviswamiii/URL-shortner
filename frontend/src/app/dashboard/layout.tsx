import { DashboardProvider } from "@/components/dashboard/DashboardContext";
import { DashboardSidebar } from "@/components/dashboard/DashboardNav";
import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";

/**
 * App layout shared by every dashboard page: sidebar, top bar and shared dashboard state. The
 * site navbar and footer are hidden here (see components/layout/SiteChrome.tsx).
 */
export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <DashboardProvider>
      <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
        <DashboardSidebar />
        <div className="min-w-0">
          <DashboardTopBar />
          <div className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
        </div>
      </div>
    </DashboardProvider>
  );
}
