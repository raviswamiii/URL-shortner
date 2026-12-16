import { LinkIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";

/** Placeholder rows in the shape of the links table while the first page loads. */
export function LinkListSkeleton() {
  return (
    <div role="status" aria-label="Loading your saved links" className="divide-y-2 divide-line-soft">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} aria-hidden="true" className="flex items-center gap-5 px-5 py-4 motion-safe:animate-pulse">
          <div className="h-8 w-28 shrink-0 rounded-lg bg-accent/30" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-2/5 rounded-full bg-lavender" />
            <div className="h-3 w-3/5 rounded-full bg-lavender-soft" />
          </div>
          <div className="hidden h-6 w-20 rounded-full bg-lavender-soft md:block" />
          <div className="hidden h-9 w-32 rounded-lg bg-lavender-soft sm:block" />
        </div>
      ))}
    </div>
  );
}

type EmptyLinksProps = {
  /** True when filters hide every link, rather than the account having none. */
  filtered: boolean;
  onClearFilters: () => void;
  onStart: () => void;
};

/** What the table shows with nothing to show: a first step, or a way out of the filters. */
export function EmptyLinks({ filtered, onClearFilters, onStart }: EmptyLinksProps) {
  return (
    <div className="px-6 py-14 text-center">
      <span
        aria-hidden="true"
        className="mx-auto grid size-14 place-items-center rounded-2xl border-2 border-line bg-accent text-accent-contrast shadow-hard-sm"
      >
        <LinkIcon width={24} height={24} strokeWidth={2.5} />
      </span>
      <h3 className="mt-5 font-display text-xl font-bold">
        {filtered ? "No links match these filters" : "Your first short link starts here"}
      </h3>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
        {filtered
          ? "Try another search or tag, or show all your links again."
          : "Paste a long URL above. Give it an alias, tags or an end date if you like, and it will land here."}
      </p>
      <button
        type="button"
        onClick={filtered ? onClearFilters : onStart}
        className={`${buttonClass(filtered ? "secondary" : "primary", "sm")} mt-6`}
      >
        {filtered ? "Clear filters" : "Paste a long URL"}
      </button>
    </div>
  );
}
