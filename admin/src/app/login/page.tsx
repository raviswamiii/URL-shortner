import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <AuthShell title="Admin log in" description="Sign in with an admin account. Customer accounts can't open the panel.">
      <LoginForm />
    </AuthShell>
  );
}
