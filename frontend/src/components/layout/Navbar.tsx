import { Logo } from "@/components/ui/Logo";
import { containerClass } from "@/components/ui/styles";
import { AuthNavActions } from "./AuthNavActions";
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
          <AuthNavActions />
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}
