"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { mainNav, shortenFormHref } from "@/config/navigation";
import { CloseIcon, MenuIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";

const MENU_ID = "mobile-menu";

/** Collapsible navigation for screens narrower than the desktop nav breakpoint. */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const close = () => setOpen(false);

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
          className="absolute inset-x-0 top-full border-b-2 border-line bg-background px-5 pb-6 pt-3 sm:px-8"
        >
          <nav aria-label="Mobile">
            <ul className="flex flex-col gap-1">
              {mainNav.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onClick={close}
                      aria-current={isActive ? "page" : undefined}
                      className={`block rounded-xl border-2 px-4 py-3 font-display text-lg font-semibold ${
                        isActive ? "border-line bg-lavender" : "border-transparent hover:border-line"
                      }`}
                    >
                      {link.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <Link
            href={shortenFormHref}
            onClick={close}
            className={`${buttonClass("primary")} mt-4 w-full sm:hidden`}
          >
            Shorten a link
          </Link>
        </div>
      )}
    </div>
  );
}
