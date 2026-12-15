import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { loginHref } from "@/config/navigation";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = {
  ...createPageMetadata({
    title: "Sign up",
    description: `Create a free ${siteConfig.name} account to save, edit and track your short links.`,
    path: "/register",
  }),
  robots: { index: false },
};

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create your account"
      description="Save your links, edit them later and see who clicks. The Free plan costs nothing."
      footer={
        <>
          Already have an account?{" "}
          <Link href={loginHref} className="font-semibold underline underline-offset-4">
            Log in
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
