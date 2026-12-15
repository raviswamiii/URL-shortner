import type { ReactNode } from "react";

export type StatusTone = "positive" | "neutral" | "attention";

const toneStyles: Record<StatusTone, string> = {
  positive: "bg-accent text-accent-contrast",
  neutral: "bg-lavender text-foreground",
  attention: "bg-pink text-accent-contrast",
};

type StatusPillProps = {
  tone: StatusTone;
  children: ReactNode;
};

/** Bold outlined status label: lime for good states, lavender for neutral, pink for states that need attention. */
export function StatusPill({ tone, children }: StatusPillProps) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full border-2 border-line px-2.5 py-0.5 text-xs font-bold ${toneStyles[tone]}`}
    >
      {children}
    </span>
  );
}
