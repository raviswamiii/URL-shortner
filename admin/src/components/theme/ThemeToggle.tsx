// Copied from frontend/src/components/theme/ThemeToggle.tsx. Keep the two copies in sync (ADR-014).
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
      className="inline-flex size-10 items-center justify-center rounded-xl text-foreground transition-colors hover:text-muted"
    >
      <MoonIcon className="dark:hidden" />
      <SunIcon className="hidden dark:block" />
    </button>
  );
}
