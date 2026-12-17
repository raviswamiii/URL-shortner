import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { ChangePasswordForm } from "@/components/auth/ChangePasswordForm";

export const metadata: Metadata = { title: "Change password" };

export default function ChangePasswordPage() {
  return (
    <AuthShell
      title="Change your password"
      description="New admin accounts start with a temporary password. Replace it to open the panel."
    >
      <ChangePasswordForm />
    </AuthShell>
  );
}
