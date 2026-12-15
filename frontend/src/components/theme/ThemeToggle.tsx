"use client";

import { useSyncExternalStore } from "react";
import { MoonIcon, SunIcon } from "@/components/ui/icons";
import { DEFAULT_THEME, getThemeSnapshot, setTheme, subscribeToTheme } from "./theme";

/**
 * Navbar button that switches between light and dark themes.
 * The icon is chosen with the `dark:` variant (moon in light mode, sun in dark mode), so it is
 * correct from the first paint. The live theme is read only for the button's accessible label.
 */
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => DEFAULT_THEME);
  const nextTheme = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      aria-label={`Switch to ${nextTheme} theme`}
      title={`Switch to ${nextTheme} theme`}
      onClick={() => setTheme(nextTheme)}
      className="inline-flex size-10 items-center justify-center rounded-xl border-2 border-line bg-surface text-foreground shadow-hard-sm transition-[transform,box-shadow] hover:-translate-x-px hover:-translate-y-px hover:shadow-hard active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
    >
      <MoonIcon className="dark:hidden" />
      <SunIcon className="hidden dark:block" />
    </button>
  );
}
