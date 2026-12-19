import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { TwoFactorCodeForm } from "@/components/auth/TwoFactorCodeForm";

export const metadata: Metadata = { title: "Two-factor code" };

export default function TwoFactorPage() {
  return (
    <AuthShell title="Enter your code" description="Open your authenticator app and enter the code it shows for SHRTO9 Admin.">
      <TwoFactorCodeForm />
    </AuthShell>
  );
}
