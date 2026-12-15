import { CheckIcon } from "@/components/ui/icons";
import { containerClass, eyebrowClass, highlightClass } from "@/components/ui/styles";
import { HeroPreview } from "./HeroPreview";
import { ShortenForm } from "./ShortenForm";

const highlights = ["Custom aliases", "QR codes", "Click analytics"];

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden">
      {/* Faint line grid behind the hero. Decorative only. */}
      <div aria-hidden="true" className="grid-pattern pointer-events-none absolute inset-0 -z-10" />

      <div
        className={`${containerClass} grid items-center gap-16 pb-24 pt-14 sm:pt-20 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-24`}
      >
        <div className="min-w-0 animate-rise">
          <p className={eyebrowClass}>Link shortener with built-in analytics</p>

          <h1
            id="hero-title"
            className="mt-6 text-[2.75rem] font-bold leading-[1.02] tracking-[-0.04em] sm:text-6xl lg:text-[4.5rem]"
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

          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            {highlights.map((highlight) => (
              <li key={highlight} className="inline-flex items-center gap-2">
                <CheckIcon width={16} height={16} strokeWidth={2.5} className="text-foreground" />
                {highlight}
              </li>
            ))}
          </ul>
        </div>

        <HeroPreview />
      </div>
    </section>
  );
}
