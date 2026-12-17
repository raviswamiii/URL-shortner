import type { Metadata } from "next";
import { SuperAdminView } from "@/components/super-admin/SuperAdminView";

export const metadata: Metadata = { title: "Super admin" };

export default function SuperAdminPage() {
  return <SuperAdminView />;
}
