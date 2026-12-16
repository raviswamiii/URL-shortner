"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { dashboardHref, loginHref, mainNav, registerHref } from "@/config/navigation";
import { CloseIcon, MenuIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";

const MENU_ID = "mobile-menu";

/** Collapsible navigation for screens narrower than the desktop nav breakpoint (lg). */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const close = () => setOpen(false);

  async function handleLogout() {
    close();
    await logout();
    if (pathname === dashboardHref) {
      router.push(loginHref);
    }
  }

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls={MENU_ID}
        onClick={() => setOpen((isOpen) => !isOpen)}
        className="inline-flex size-10 items-center justify-center rounded-xl border-2 border-line bg-surface text-foreground shadow-hard-sm"
      >
        {open ? <CloseIcon /> : <MenuIcon />}
      </button>

      {open && (
        <div
          id={MENU_ID}
          className="absolute inset-x-0 top-full max-h-[calc(100dvh-4.25rem)] overflow-y-auto border-b-2 border-line bg-background px-5 pb-6 pt-3 sm:px-8"
        >
          <nav aria-label="Mobile">
            <ul className="grid gap-1">
              {mainNav.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onClick={close}
                      aria-current={isActive ? "page" : undefined}
                      className={`block rounded-xl px-4 py-3 font-display text-lg font-semibold transition-colors ${
                        isActive
                          ? "bg-lavender text-foreground"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {link.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          {/* The navbar shows these from the sm breakpoint up, so the menu only repeats them on phones. */}
          {user ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:hidden">
              <Link href={dashboardHref} onClick={close} className={`${buttonClass("primary")} w-full`}>
                Dashboard
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className={`${buttonClass("secondary")} w-full`}
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:hidden">
              <Link href={loginHref} onClick={close} className={`${buttonClass("secondary")} w-full`}>
                Log in
              </Link>
              <Link href={registerHref} onClick={close} className={`${buttonClass("primary")} w-full`}>
                Sign up
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
