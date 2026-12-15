"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { mainNav } from "@/config/navigation";

/** Desktop navigation links. The current page is highlighted. */
export function MainNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="hidden lg:block">
      <ul className="flex items-center gap-1">
        {mainNav.map((link) => {
          const isActive = pathname === link.href;
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative block px-3 py-2 text-sm font-semibold transition-colors after:absolute after:inset-x-3 after:bottom-0.5 after:h-[3px] after:origin-left after:rounded-full after:bg-accent after:transition-transform after:duration-200 motion-reduce:after:transition-none ${
                  isActive
                    ? "text-foreground after:scale-x-100"
                    : "text-muted after:scale-x-0 hover:text-foreground hover:after:scale-x-100"
                }`}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
