import { PlanCards } from "@/components/plans/PlanCards";
import { PlanComparison } from "@/components/plans/PlanComparison";
import { CallToAction } from "@/components/shared/CallToAction";
import { PageHeader } from "@/components/shared/PageHeader";
import { highlightClass } from "@/components/ui/styles";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Plans",
  description: "Compare the Free, Pro and Business plans and what each one includes.",
  path: "/plans",
});

export default function PlansPage() {
  return (
    <>
      <PageHeader
        eyebrow="Plans"
        title={
          <>
            Pick a plan
            <br />
            <span className={highlightClass}>that fits</span>
          </>
        }
        description="Start free and upgrade when you need branded domains, longer analytics history or API access."
      />
      <PlanCards />
      <PlanComparison />
      <CallToAction
        title="Not sure yet? Start free."
        description="Shorten your first link now and see what the analytics show."
        secondaryLink={{ label: "Compare features", href: "/features" }}
      />
    </>
  );
}
