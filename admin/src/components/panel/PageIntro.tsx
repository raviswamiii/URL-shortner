import type { ReactNode } from "react";

/** One line about the page under the top bar's title, with optional actions on the right. */
export function PageIntro({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <p className="max-w-2xl text-base leading-relaxed text-muted">{children}</p>
      {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
    </div>
  );
}
