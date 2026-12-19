"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAdminAuth } from "@/components/auth/AdminAuthProvider";
import { nextAuthStep } from "@/lib/authSteps";
import { buttonClass } from "@/components/ui/styles";
import { PanelSidebar } from "./PanelNav";
import { PanelTopBar } from "./PanelTopBar";
import { CenteredMessage } from "./states";

/**
 * Wraps every panel page. Only a signed-in admin with a permanent password and a session that
 * passed 2FA gets past it: others go to log in, or to the step they still have to take (see
 * `nextAuthStep`). The backend enforces the same rules on every request; this only keeps the
 * screens consistent.
 */
export function PanelShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { status, account, loadError, retry } = useAdminAuth();
  const pendingStep = account ? nextAuthStep(account) : null;

  useEffect(() => {
    if (status === "signed_out") router.replace("/login");
    else if (status === "signed_in" && pendingStep) router.replace(pendingStep);
  }, [status, pendingStep, router]);

  if (status === "unavailable") {
    return (
      <CenteredMessage>
        <p className="font-display text-lg font-bold">Couldn&apos;t reach the backend</p>
        <p className="mt-2 text-sm text-muted">{loadError}</p>
        <button type="button" onClick={retry} className={`${buttonClass("secondary", "sm")} mt-5`}>
          Try again
        </button>
      </CenteredMessage>
    );
  }

  if (status !== "signed_in" || !account || pendingStep) {
    return (
      <CenteredMessage>
        <p role="status" className="text-sm text-muted">
          {status === "loading" ? "Checking your session..." : "Redirecting..."}
        </p>
      </CenteredMessage>
    );
  }

  return (
    <div className="min-h-dvh xl:grid xl:grid-cols-[17rem_minmax(0,1fr)]">
      <PanelSidebar />
      <div className="min-w-0">
        <PanelTopBar />
        <div className="px-4 py-6 sm:px-6 xl:px-8 xl:py-8">{children}</div>
      </div>
    </div>
  );
}
