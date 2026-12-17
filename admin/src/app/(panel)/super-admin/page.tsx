import type { Metadata } from "next";
import { SuperAdminView } from "@/components/super-admin/SuperAdminView";

export const metadata: Metadata = { title: "Super admin" };

// PanelShell shows this page only after the client-side session check, so Next.js can't
// prerender it to validate instant navigation. Skip that dev-only check.
export const instant = false;

export default function SuperAdminPage() {
  return <SuperAdminView />;
}
