// Copied from frontend/src/components/theme/theme.ts. Keep the two copies in sync (ADR-014).
/**
 * Theme handling. The active theme is stored as the `dark` class on <html>,
 * which the CSS tokens in globals.css switch on, and persisted in localStorage.
 */
export type Theme = "light" | "dark";

export const DEFAULT_THEME: Theme = "light";

const STORAGE_KEY = "theme";

/**
 * Runs in <head> before the page paints, so a saved dark theme never flashes light first.
 * Kept as a plain string because it must execute before React loads.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}");if(t!=="light"&&t!=="dark")t="${DEFAULT_THEME}";var r=document.documentElement;r.classList.toggle("dark",t==="dark");r.style.colorScheme=t;}catch(e){}})();`;

export function getThemeSnapshot(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/** Notifies subscribers whenever the theme class on <html> changes. */
export function subscribeToTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

export function setTheme(theme: Theme): void {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;

  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable (e.g. blocked cookies); the theme still applies for this visit.
  }
}
