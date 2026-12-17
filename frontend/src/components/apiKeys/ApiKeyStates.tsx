import { KeyIcon } from "@/components/ui/icons";
import { buttonClass, cardClass } from "@/components/ui/styles";

/** Placeholder card in the shape of an API key while the list loads. */
export function ApiKeysSkeleton() {
  return (
    <div role="status" aria-label="Loading your API keys" className={`${cardClass} p-5 shadow-hard sm:p-6`}>
      <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
        <div className="h-5 w-44 rounded-full bg-lavender" />
        <div className="h-3.5 w-64 rounded-full bg-lavender-soft" />
        <div className="h-3.5 w-52 rounded-full bg-lavender-soft" />
      </div>
    </div>
  );
}

/** No keys yet: what a key is for. */
export function ApiKeysEmpty() {
  return (
    <div className={`${cardClass} px-6 py-12 text-center shadow-hard`}>
      <span
        aria-hidden="true"
        className="mx-auto grid size-14 place-items-center rounded-2xl border-2 border-line bg-accent text-accent-contrast shadow-hard-sm"
      >
        <KeyIcon width={24} height={24} />
      </span>
      <h2 className="mt-5 font-display text-xl font-bold">No API keys yet</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
        Create a key above to use the API from your own scripts and apps. Each key works until you revoke it.
      </p>
    </div>
  );
}

/** Loading the list failed for a reason other than the session. */
export function ApiKeysLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={`${cardClass} flex flex-col gap-3 p-5 shadow-hard sm:flex-row sm:items-center sm:justify-between`}>
      <p role="alert" className="text-sm">
        {message}
      </p>
      <button type="button" onClick={onRetry} className={buttonClass("secondary", "sm")}>
        Try again
      </button>
    </div>
  );
}
