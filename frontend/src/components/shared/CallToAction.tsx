import Link from "next/link";
import { shortenFormHref, type NavLink } from "@/config/navigation";
import { ArrowRightIcon } from "@/components/ui/icons";
import { buttonClass, containerClass } from "@/components/ui/styles";

type CallToActionProps = {
  title?: string;
  description?: string;
  /** The second button. Pages that are the default target (e.g. Plans) pass a different link. */
  secondaryLink?: NavLink;
};

const defaultSecondaryLink: NavLink = { label: "See plans", href: "/plans" };

/** Closing call to action at the bottom of each page: a bold lavender panel with two buttons. */
export function CallToAction({
  title = "Your next link, shorter and measurable.",
  description = "Paste a URL to get started, or compare what each plan includes.",
  secondaryLink = defaultSecondaryLink,
}: CallToActionProps) {
  return (
    <section aria-labelledby="cta-title" className="pb-24 sm:pb-28">
      <div className={containerClass}>
        <div className="reveal relative isolate overflow-hidden rounded-[2rem] border-2 border-line bg-lavender px-6 py-16 text-center shadow-hard-lg sm:px-12 sm:py-24">
          <div aria-hidden="true" className="grid-pattern pointer-events-none absolute inset-0 -z-10" />

          <h2
            id="cta-title"
            className="mx-auto max-w-2xl text-balance text-[2.25rem] font-bold leading-[1.05] tracking-[-0.035em] sm:text-[3.25rem]"
          >
            {title}
          </h2>
          <p className="mx-auto mt-5 max-w-lg text-balance text-lg leading-relaxed text-muted">{description}</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link href={shortenFormHref} className={buttonClass("primary")}>
              Shorten a link
              <ArrowRightIcon width={18} height={18} />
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
