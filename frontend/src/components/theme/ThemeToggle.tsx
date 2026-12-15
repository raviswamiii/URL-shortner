"use client";

import { useSyncExternalStore } from "react";
import { MoonIcon, SunIcon } from "@/components/ui/icons";
import {
  DEFAULT_THEME,
  getThemeSnapshot,
  setTheme,
  subscribeToTheme,
  type Theme,
} from "./theme";

const options: { value: Theme; label: string; Icon: typeof SunIcon }[] = [
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
];

/** Segmented Light / Dark switch. Reads the live theme from <html>, so it always matches the page. */
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => DEFAULT_THEME);

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="grid grid-cols-2 gap-1 rounded-xl border-2 border-line bg-lavender-soft p-1"
    >
      {options.map(({ value, label, Icon }) => {
        const selected = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setTheme(value)}
            className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg border-2 font-display text-sm font-semibold transition-colors ${
              selected
                ? "border-line bg-accent text-accent-contrast"
                : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            <Icon width={16} height={16} />
            {label}
          </button>
        );
      })}
    </div>
  );
}
