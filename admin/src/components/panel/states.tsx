import type { ReactNode } from "react";
import { AlertIcon } from "@/components/ui/adminIcons";
import { buttonClass, cardClass } from "@/components/ui/styles";

/** Placeholder rows while a list loads for the first time. */
export function LoadingRows({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-label={label} className="divide-y-2 divide-line-soft">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} aria-hidden="true" className="flex items-center gap-5 px-5 py-4 motion-safe:animate-pulse">
          <div className="size-9 shrink-0 rounded-xl bg-accent/30" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-2/5 rounded-full bg-lavender" />
            <div className="h-3 w-3/5 rounded-full bg-lavender-soft" />
          </div>
          <div className="hidden h-6 w-20 rounded-full bg-lavender-soft md:block" />
        </div>
      ))}
    </div>
  );
}

type EmptyStateProps = {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
};

export function EmptyState({ icon, title, text, action }: EmptyStateProps) {
  return (
    <div className="px-6 py-14 text-center">
      <span
        aria-hidden="true"
        className="mx-auto grid size-14 place-items-center rounded-2xl border-2 border-line bg-accent text-accent-contrast shadow-hard-sm"
      >
        {icon}
      </span>
      <h3 className="mt-5 font-display text-xl font-bold">{title}</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">{text}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

/** A failed load, with a way to try again. */
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="px-6 py-12 text-center">
      <span
        aria-hidden="true"
        className="mx-auto grid size-14 place-items-center rounded-2xl border-2 border-line bg-pink text-accent-contrast shadow-hard-sm"
      >
        <AlertIcon width={24} height={24} />
      </span>
      <h3 className="mt-5 font-display text-xl font-bold">Couldn&apos;t load this</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">{message}</p>
      <button type="button" onClick={onRetry} className={`${buttonClass("secondary", "sm")} mt-6`}>
        Try again
      </button>
    </div>
  );
}

/** Result of the last action on the page, e.g. "Blocked ana@example.com." */
export function Notice({ message, onDismiss }: { message: string | null; onDismiss: () => void }) {
  return (
    <div role="status" aria-live="polite">
      {message ? (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl border-2 border-line bg-accent px-4 py-3 text-sm font-semibold text-accent-contrast shadow-hard-sm">
          <span className="min-w-0 break-words">{message}</span>
          <button type="button" onClick={onDismiss} className="shrink-0 underline underline-offset-4">
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Outlined card holding a list, with a heading row. */
export function ListCard({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className={`${cardClass} overflow-hidden shadow-hard`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line px-5 py-4">
        <h2 className="font-display text-lg font-bold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Centered message used while the session is checked or when the backend can't be reached. */
export function CenteredMessage({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-md rounded-3xl border-2 border-line bg-surface p-6 text-center shadow-hard">{children}</div>
    </div>
  );
}
