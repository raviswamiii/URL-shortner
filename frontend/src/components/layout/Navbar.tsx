import Link from "next/link";
import { shortenFormHref } from "@/config/navigation";
import { Logo } from "@/components/ui/Logo";
import { buttonClass, containerClass } from "@/components/ui/styles";
import { MainNav } from "./MainNav";
import { MobileMenu } from "./MobileMenu";
import { SettingsMenu } from "./SettingsMenu";

export function Navbar() {
  return (
    <header
      id="top"
      className="sticky top-0 z-40 border-b-2 border-line bg-background/90 backdrop-blur-md"
    >
      <div className={`${containerClass} flex h-[4.25rem] items-center justify-between gap-4`}>
        <div className="flex items-center gap-10">
          <Logo />
          <MainNav />
        </div>

        <div className="flex items-center gap-3">
          <SettingsMenu />
          {/* Wrapper controls visibility so it never conflicts with the button's own display class. */}
          <div className="hidden sm:block">
            <Link href={shortenFormHref} className={buttonClass("primary", "sm")}>
              Shorten a link
            </Link>
          </div>
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}
