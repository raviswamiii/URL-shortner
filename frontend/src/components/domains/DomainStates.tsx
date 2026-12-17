import { GlobeIcon } from "@/components/ui/icons";
import { buttonClass, cardClass } from "@/components/ui/styles";

/** Placeholder card in the shape of a domain while the list loads. */
export function DomainsSkeleton() {
  return (
    <div role="status" aria-label="Loading your domains" className={`${cardClass} p-5 shadow-hard sm:p-6`}>
      <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
        <div className="h-5 w-52 rounded-full bg-lavender" />
        <div className="h-3.5 w-40 rounded-full bg-lavender-soft" />
        <div className="h-24 rounded-2xl bg-lavender-soft" />
        <div className="h-24 rounded-2xl bg-lavender-soft" />
      </div>
    </div>
  );
}

/** No domains yet: what connecting one gives. */
export function DomainsEmpty() {
  return (
    <div className={`${cardClass} px-6 py-12 text-center shadow-hard`}>
      <span
        aria-hidden="true"
        className="mx-auto grid size-14 place-items-center rounded-2xl border-2 border-line bg-accent text-accent-contrast shadow-hard-sm"
      >
        <GlobeIcon width={24} height={24} />
      </span>
      <h2 className="mt-5 font-display text-xl font-bold">No domains yet</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
        Short links on your own domain are easier to trust and to remember. Add one above to get its DNS records.
      </p>
    </div>
  );
}

/** Loading the list failed for a reason other than the session. */
export function DomainsLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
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
