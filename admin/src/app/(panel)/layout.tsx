import type { ReactNode } from "react";
import { PanelShell } from "@/components/panel/PanelShell";

/** Sidebar, top bar and the session check shared by every panel page. */
export default function PanelLayout({ children }: { children: ReactNode }) {
  return <PanelShell>{children}</PanelShell>;
}
