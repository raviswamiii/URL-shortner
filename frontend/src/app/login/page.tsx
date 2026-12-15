import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { registerHref } from "@/config/navigation";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = {
  ...createPageMetadata({
    title: "Log in",
    description: `Log in to manage your ${siteConfig.name} links and analytics.`,
    path: "/login",
  }),
  robots: { index: false },
};

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      description="Log in to manage your links and see how they perform."
      footer={
        <>
          New to {siteConfig.name}?{" "}
          <Link href={registerHref} className="font-semibold underline underline-offset-4">
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
