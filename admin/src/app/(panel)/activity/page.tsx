import type { Metadata } from "next";
import { ActivityView } from "@/components/activity/ActivityView";

export const metadata: Metadata = { title: "Activity log" };

// PanelShell shows this page only after the client-side session check, so Next.js can't
// prerender it to validate instant navigation. Skip that dev-only check.
export const instant = false;

export default function ActivityPage() {
  return <ActivityView />;
}
