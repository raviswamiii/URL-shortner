import { containerClass, dotGridClass, highlightClass } from "@/components/ui/styles";
import { HeroPreview } from "./HeroPreview";
import { ShortenForm } from "./ShortenForm";

export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden border-b-2 border-line bg-lavender"
    >
      {/* Faint dot grid: the only background pattern on the page. */}
      <div aria-hidden="true" className={dotGridClass} />

      <div
        className={`${containerClass} grid items-center gap-12 py-16 sm:py-20 lg:grid-cols-[1.05fr_1fr] lg:py-24`}
      >
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 rounded-full border-2 border-line bg-surface px-3 py-1 text-xs font-semibold">
            <span aria-hidden="true" className="size-2 rounded-full border-2 border-line bg-accent" />
            Link shortener with built-in analytics
          </p>
          <h1
            id="hero-title"
            className="mt-6 text-[2.6rem] font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-6xl lg:text-[4rem]"
          >
            Short links that{" "}
            <span className={highlightClass}>report back</span>
            .
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
            Shorten any URL, share it anywhere, and see exactly who clicked, when and from where.
          </p>
          <div className="mt-8 max-w-xl">
            <ShortenForm />
          </div>
        </div>

        <HeroPreview />
      </div>
    </section>
  );
}
