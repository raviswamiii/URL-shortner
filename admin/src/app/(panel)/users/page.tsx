import type { Metadata } from "next";
import { UsersView } from "@/components/users/UsersView";

export const metadata: Metadata = { title: "Users" };

// PanelShell shows this page only after the client-side session check, so Next.js can't
// prerender it to validate instant navigation. Skip that dev-only check.
export const instant = false;

export default function UsersPage() {
  return <UsersView />;
}
