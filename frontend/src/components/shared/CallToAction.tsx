import Link from "next/link";
import { shortenFormHref, type NavLink } from "@/config/navigation";
import { buttonClass, containerClass } from "@/components/ui/styles";

type CallToActionProps = {
  title?: string;
  description?: string;
  /** The second button. Pages that are the default target (e.g. Plans) pass a different link. */
  secondaryLink?: NavLink;
};

const defaultSecondaryLink: NavLink = { label: "See plans", href: "/plans" };

/** Closing call to action at the bottom of each page. */
export function CallToAction({
  title = "Your next link, shorter and measurable.",
  description = "Paste a URL to get started, or compare what each plan includes.",
  secondaryLink = defaultSecondaryLink,
}: CallToActionProps) {
  return (
    <section aria-labelledby="cta-title" className="pb-20 sm:pb-24">
      <div className={containerClass}>
        <div className="grid items-center gap-8 rounded-3xl border-2 border-line bg-lavender px-6 py-12 sm:px-12 sm:py-14 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 id="cta-title" className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              {title}
            </h2>
            <p className="mt-3 text-lg leading-relaxed text-muted">{description}</p>
          </div>
          <div className="flex flex-wrap gap-4 lg:justify-end">
            <Link href={shortenFormHref} className={buttonClass("primary")}>
              Shorten a link
            </Link>
            <Link href={secondaryLink.href} className={buttonClass("secondary")}>
              {secondaryLink.label}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
