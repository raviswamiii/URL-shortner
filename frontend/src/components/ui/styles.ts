/** Shared class names so page width and button styles stay consistent across the site. */
export const containerClass = "mx-auto w-full max-w-6xl px-5 sm:px-8";

type ButtonVariant = "primary" | "secondary";
type ButtonSize = "md" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 rounded-xl border-2 border-line font-display font-semibold whitespace-nowrap transition-[transform,box-shadow] duration-150 hover:-translate-x-px hover:-translate-y-px active:translate-x-0.5 active:translate-y-0.5";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-contrast",
  secondary: "bg-surface text-foreground",
};

const sizes: Record<ButtonSize, string> = {
  md: "h-12 px-6 text-base shadow-hard hover:shadow-hard-lg active:shadow-hard-sm",
  sm: "h-10 px-4 text-sm shadow-hard-sm hover:shadow-hard active:shadow-none",
};

/** Chunky outlined button with a hard offset shadow that presses in when clicked. */
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md"): string {
  return `${base} ${variants[variant]} ${sizes[size]}`;
}

/**
 * Faint dot-grid pattern behind lavender header bands. Put it on an empty decorative div
 * inside a `relative isolate` parent.
 */
export const dotGridClass =
  "absolute inset-0 -z-10 opacity-[0.12] [background-image:radial-gradient(var(--line)_1px,transparent_1.5px)] [background-size:24px_24px]";

/** Lime outlined highlight for the key phrase in a page heading. */
export const highlightClass =
  "whitespace-nowrap rounded-xl border-2 border-line bg-accent px-2.5 text-accent-contrast [box-decoration-break:clone]";

/** Small section label shown above section headings. */
export const eyebrowClass =
  "inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted before:size-2 before:rounded-[3px] before:border-2 before:border-line before:bg-accent";
