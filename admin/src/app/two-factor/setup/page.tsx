import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { TwoFactorSetupForm } from "@/components/auth/TwoFactorSetupForm";

export const metadata: Metadata = { title: "Set up two-factor" };

export default function TwoFactorSetupPage() {
  return (
    <AuthShell
      title="Set up two-factor authentication"
      description="Every admin signs in with a code from an authenticator app as well as a password."
    >
      <TwoFactorSetupForm />
    </AuthShell>
  );
}
