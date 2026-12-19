import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { RecoveryCodesForm } from "@/components/auth/RecoveryCodesForm";

export const metadata: Metadata = { title: "Recovery codes" };

export default function RecoveryCodesPage() {
  return (
    <AuthShell
      title="New recovery codes"
      description="Each recovery code opens the panel once in place of an authenticator code."
    >
      <RecoveryCodesForm />
    </AuthShell>
  );
}
