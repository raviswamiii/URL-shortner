import Link from "next/link";
import { loginHref, registerHref } from "@/config/navigation";
import { Logo } from "@/components/ui/Logo";
import { buttonClass, containerClass } from "@/components/ui/styles";
import { MainNav } from "./MainNav";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { MobileMenu } from "./MobileMenu";

export function Navbar() {
  return (
    <header
      className="sticky top-0 z-40 short:relative border-b-2 border-line bg-background/90 backdrop-blur-md"
    >
      <div className={`${containerClass} flex h-[4.25rem] items-center justify-between gap-4`}>
        <div className="flex items-center gap-8">
          <Logo />
          <MainNav />
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          {/* Wrapper controls visibility so it never conflicts with the button's own display class. */}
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
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}
