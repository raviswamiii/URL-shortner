// Copied from frontend/src/components/ui/styles.ts. Keep the two copies in sync (ADR-014).
/**
 * Shared class names so spacing, type, cards and buttons look the same on every page.
 * Design language: bold dark outlines and hard offset shadows on cards and buttons; thin soft
 * lines only for dividers; pastel fills (lavender, lime, pink) for emphasis.
 */
/**
 * Page width for every section, the navbar and the footer. 80rem (1280px) up to 1536px screens,
 * then wider on big screens so the sides don't sit empty: 84rem (1344px) from 1536px and
 * 92rem (1472px) from 1800px. The breakpoint is written in rem so Tailwind orders it after `2xl`.
 */
export const containerClass =
  "mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-10 2xl:max-w-[84rem] min-[112.5rem]:max-w-[92rem]";

type ButtonVariant = "primary" | "secondary" | "danger";
type ButtonSize = "md" | "sm";

/*
 * Hover lifts use the `translate` property (Tailwind 4), not `transform`, so they still work on
 * elements that also run the `.reveal` scroll animation, which animates `transform`.
 */
const base =
  "inline-flex items-center justify-center gap-2 rounded-xl border-2 border-line font-display font-semibold whitespace-nowrap shadow-hard-sm [&>svg]:shrink-0 transition-[translate,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-hard active:translate-y-0 active:shadow-none";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-contrast",
  secondary: "bg-surface text-foreground",
  /** Destructive actions such as deleting a link. */
  danger: "bg-pink text-accent-contrast",
};

const sizes: Record<ButtonSize, string> = {
  md: "h-12 px-6 text-base",
  sm: "h-10 px-4 text-sm",
};

/** Chunky outlined button with a hard offset shadow that lifts on hover and presses in when clicked. */
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md"): string {
  return `${base} ${variants[variant]} ${sizes[size]}`;
}

/**
 * Square icon-only button with the same lift-and-press feel as `buttonClass`. Give it an
 * `aria-label` and a `title` (the visible hint for mouse users).
 */
export const iconButtonClass = `${base} size-10 shrink-0 bg-surface text-foreground`;

/** Bold outlined card. Add `shadow-hard` or `shadow-hard-lg` where it is used, depending on its size. */
export const cardClass = "rounded-3xl border-2 border-line bg-surface";

/** Hover lift for cards (see the note on `translate` above). */
export const cardHoverClass =
  "transition-[translate,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-hard-lg";

/** Rounded, outlined lavender panel that groups a section, used instead of full-width tinted bands. */
export const panelClass = "rounded-[2rem] border-2 border-line bg-lavender";

/**
 * Pastel fills for icon tiles and previews, so neighbouring items are easy to tell apart.
 * Pink and lime are toned down in dark mode, where they would otherwise look muddy.
 */
export const tintClasses = ["bg-lavender", "bg-pink/45 dark:bg-pink/15", "bg-accent/40 dark:bg-accent/15"] as const;

/** Small outlined pill with a lime dot, shown above page and section headings. */
export const eyebrowClass =
  "inline-flex items-center gap-2 rounded-full border-2 border-line bg-surface px-3 py-1 text-xs font-semibold text-foreground before:size-1.5 before:rounded-full before:bg-accent";

/**
 * Lime highlighter mark behind the full height of the key phrase of a heading, the same shape in
 * both themes. In dark mode the text turns dark, because the theme's light text would be hard to
 * read on lime.
 * The mark sits at z-index -10, so the heading needs an `isolate` ancestor (PageHeader and the
 * home hero have one); without it the mark would slip behind the page background.
 */
export const highlightClass =
  "relative whitespace-nowrap after:absolute after:inset-x-[-0.08em] after:bottom-[0.06em] after:top-[0.2em] after:-z-10 after:rounded-md after:bg-accent dark:text-accent-contrast";

/**
 * Page h1 (inner pages). The home hero uses a larger size of its own. The highlighted phrase sits
 * on its own line and never wraps, so the smallest size (34px at 320px) keeps the longest one,
 * "explain themselves", inside the heading.
 */
export const pageTitleClass =
  "text-balance text-[length:clamp(2.125rem,1.5rem_+_3vw,4rem)] font-bold leading-[1.04] tracking-[-0.04em] short:text-[2.25rem]";

export const sectionTitleClass =
  "text-balance text-[length:clamp(1.875rem,1.4rem_+_1.8vw,2.75rem)] font-bold leading-[1.08] tracking-[-0.03em]";

export const sectionLeadClass = "mt-4 text-lg leading-relaxed text-muted";

/*
 * Vertical rhythm. Every section uses the same top and bottom padding, so the gap between any
 * two sections is the same on every page; sections never add extra wrappers for spacing.
 */
const sectionTopClass = "pt-12 sm:pt-14 lg:pt-16";
export const sectionBottomClass = "pb-12 sm:pb-14 lg:pb-16";
export const sectionSpacingClass = `${sectionTopClass} ${sectionBottomClass}`;

/** Top padding of the first block on a page (home hero, page header, auth pages). Smaller on phones held sideways. */
export const pageTopSpacingClass = "pt-12 sm:pt-16 lg:pt-20 short:pt-8";

/** Inner padding of a `panelClass` panel. */
export const panelPaddingClass = "px-5 py-12 sm:px-10 sm:py-14 lg:px-14 lg:py-16";

/** Inline text link with a soft underline that turns lime on hover. */
export const textLinkClass =
  "inline-flex items-center gap-1.5 font-semibold text-foreground underline decoration-line-soft decoration-2 underline-offset-[6px] transition-colors hover:decoration-accent";
