"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { nextAuthStep } from "@/lib/authSteps";
import { useAdminAuth } from "./AdminAuthProvider";

/**
 * Keeps a sign-in step page in step with the account: signed-out visitors go to log in, and an
 * account at a different step goes there (`expected` is this page's step, or null for pages that
 * need the panel open). `hold` pauses it, for example while recovery codes are on screen.
 */
export function useAuthStepGuard(expected: string | null, hold = false) {
  const router = useRouter();
  const auth = useAdminAuth();
  const { status, account } = auth;
  const step = account ? nextAuthStep(account) : null;
  const onThisStep = status === "signed_in" && account !== null && step === expected;

  useEffect(() => {
    if (hold) return;
    if (status === "signed_out") router.replace("/login");
    else if (status === "signed_in" && account && step !== expected) router.replace(step ?? "/");
  }, [hold, status, account, step, expected, router]);

  return { ...auth, onThisStep };
}
