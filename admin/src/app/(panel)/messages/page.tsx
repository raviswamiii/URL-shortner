import type { Metadata } from "next";
import { MessagesView } from "@/components/messages/MessagesView";

export const metadata: Metadata = { title: "Messages" };

// PanelShell shows this page only after the client-side session check, so Next.js can't
// prerender it to validate instant navigation. Skip that dev-only check.
export const instant = false;

export default function MessagesPage() {
  return <MessagesView />;
}
