import Link from "next/link";
import { shortenFormHref } from "@/config/navigation";
import { plans } from "@/content/plans";
import { CheckList } from "@/components/ui/CheckList";
import { buttonClass, cardHoverClass, containerClass, sectionSpacingClass } from "@/components/ui/styles";

/** One card per plan. The recommended plan is tinted and raised with a larger hard shadow. */
export function PlanCards() {
  return (
    <section aria-label="Plans" className={sectionSpacingClass}>
      <div className={containerClass}>
        <ul className="grid gap-8 lg:grid-cols-3 lg:items-start lg:gap-6">
          {plans.map((plan) => (
            <li
              key={plan.name}
              className={`reveal relative flex flex-col rounded-3xl border-2 border-line p-7 ${cardHoverClass} ${
                plan.recommended ? "bg-lavender shadow-hard-lg" : "bg-surface shadow-hard"
              }`}
            >
              {plan.recommended ? (
                <p className="absolute -top-3.5 left-7 rounded-full border-2 border-line bg-accent px-3 py-0.5 text-xs font-bold text-accent-contrast">
                  Recommended
                </p>
              ) : null}

              <h2 className="text-2xl font-bold">{plan.name}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{plan.description}</p>

              <p className="mt-6 flex items-baseline gap-1.5">
                <span className="font-display text-5xl font-extrabold tracking-tight">
                  ${plan.monthlyPrice}
                </span>
                <span className="text-sm text-muted">/ month</span>
              </p>

              <Link
                href={shortenFormHref}
                className={`${buttonClass(plan.recommended ? "primary" : "secondary")} mt-6 w-full`}
              >
                Start with {plan.name}
              </Link>

              <CheckList items={plan.highlights} className="mt-7 text-sm" />
            </li>
          ))}
        </ul>

        <p className="mt-8 text-sm text-muted">Prices in US dollars, billed monthly.</p>
      </div>
    </section>
  );
}
