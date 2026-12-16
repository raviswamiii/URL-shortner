"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { buttonClass } from "@/components/ui/styles";
import { dashboardHref, loginHref, registerHref } from "@/config/navigation";

/** Desktop header auth actions, switching between guest and signed-in navigation. */
export function AuthNavActions() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  async function handleLogout() {
    await logout();
    if (pathname === dashboardHref) {
      router.push(loginHref);
    }
  }

  if (user) {
    return (
      <div className="hidden items-center gap-3 sm:flex">
        <Link
          href={dashboardHref}
          className="rounded-lg px-2 py-1.5 text-sm font-semibold underline-offset-4 hover:underline"
        >
          Dashboard
        </Link>
        <button type="button" onClick={handleLogout} className={buttonClass("secondary", "sm")}>
          Log out
        </button>
      </div>
    );
  }

  return (
    <div className="hidden items-center gap-3 sm:flex">
      <Link
        href={loginHref}
        className="rounded-lg px-2 py-1.5 text-sm font-semibold underline-offset-4 hover:underline"
      >
        Log in
      </Link>
      <Link href={registerHref} className={buttonClass("primary", "sm")}>
        Sign up
      </Link>
    </div>
  );
}
