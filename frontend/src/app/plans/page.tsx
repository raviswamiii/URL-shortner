import type { Metadata } from "next";
import { PlanCards } from "@/components/plans/PlanCards";
import { PlanComparison } from "@/components/plans/PlanComparison";
import { CallToAction } from "@/components/shared/CallToAction";
import { PageHeader } from "@/components/shared/PageHeader";
import { highlightClass } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "Plans",
  description: "Compare the Free, Pro and Business plans and what each one includes.",
};

export default function PlansPage() {
  return (
    <>
      <PageHeader
        eyebrow="Plans"
        title={
          <>
            Pick a plan that <span className={highlightClass}>fits</span>
          </>
        }
        description="Start free and upgrade when you need branded domains, longer analytics history or a team."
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
