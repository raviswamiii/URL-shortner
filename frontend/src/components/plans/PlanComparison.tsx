import { comparisonRows, plans, type ComparisonValue } from "@/content/plans";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { CheckMark } from "@/components/ui/CheckList";
import { containerClass, sectionSpacingClass } from "@/components/ui/styles";

function ComparisonCell({ value }: { value: ComparisonValue }) {
  if (typeof value === "string") {
    return <span className="font-mono">{value}</span>;
  }
  if (value) {
    return <CheckMark label="Included" />;
  }
  return (
    <span className="text-muted">
      <span aria-hidden="true">—</span>
      <span className="sr-only">Not included</span>
    </span>
  );
}

/** Feature-by-feature table of what each plan includes. */
export function PlanComparison() {
  return (
    <section aria-labelledby="compare-title" className={`border-t border-line-soft ${sectionSpacingClass}`}>
      <div className={containerClass}>
        <SectionHeading id="compare-title" eyebrow="Compare" title="What each plan includes" />

        <div className="reveal mt-10 overflow-hidden sm:mt-12 rounded-3xl border-2 border-line bg-surface shadow-hard-lg">
          {/* relative: keeps the absolutely positioned sr-only cell labels inside the scroll area. */}
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <caption className="sr-only">Features included in each plan</caption>
              <thead>
                <tr className="border-b-2 border-line text-left">
                  <th
                    scope="col"
                    className="px-5 py-4 text-xs font-semibold uppercase tracking-[0.1em] text-muted"
                  >
                    Feature
                  </th>
                  {plans.map((plan) => (
                    <th key={plan.name} scope="col" className="px-5 py-4 text-center font-display text-base font-bold">
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map((row) => (
                  <tr key={row.feature} className="border-t border-line-soft first:border-t-0">
                    <th scope="row" className="px-5 py-3.5 text-left font-medium">
                      {row.feature}
                    </th>
                    {plans.map((plan) => (
                      <td key={plan.name} className="px-5 py-3.5 text-center">
                        <span className="inline-flex justify-center">
                          <ComparisonCell value={row.values[plan.name]} />
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
