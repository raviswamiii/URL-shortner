import { SectionHeading } from "@/components/shared/SectionHeading";
import { StatusPill, type StatusTone } from "@/components/ui/StatusPill";
import { containerClass } from "@/components/ui/styles";

type DomainStatus = {
  label: string;
  tone: StatusTone;
  meaning: string;
  nextStep: string;
};

const statuses: DomainStatus[] = [
  {
    label: "Verified",
    tone: "positive",
    meaning: "Your DNS record is in place and the domain is ready.",
    nextStep: "Nothing. New links can use the domain.",
  },
  {
    label: "Pending",
    tone: "neutral",
    meaning: "We are waiting to see your DNS record.",
    nextStep: "Wait and check again. DNS changes can take up to 48 hours to spread.",
  },
  {
    label: "Action needed",
    tone: "attention",
    meaning: "The record is missing or does not match.",
    nextStep: "Check that the type, name and value match exactly, then check again.",
  },
];

/** Explains each domain status a customer can see after adding a domain. */
export function DomainStatusGuide() {
  return (
    <section id="status" aria-labelledby="status-title" className="scroll-mt-20 py-20 sm:py-24">
      <div className={containerClass}>
        <SectionHeading
          id="status-title"
          eyebrow="Domain status"
          title="What each status means"
          description="After you add a domain, its status tells you whether it is ready to use."
        />

        <div className="mt-10 overflow-hidden rounded-2xl border-2 border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <caption className="sr-only">Domain statuses and what to do for each</caption>
              <thead>
                <tr className="border-b-2 border-line text-left text-xs uppercase tracking-[0.1em] text-muted">
                  <th scope="col" className="px-5 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-5 py-3 font-semibold">What it means</th>
                  <th scope="col" className="px-5 py-3 font-semibold">What to do</th>
                </tr>
              </thead>
              <tbody>
                {statuses.map((status) => (
                  <tr key={status.label} className="border-t-2 border-line/10 align-top first:border-t-0">
                    <th scope="row" className="px-5 py-4 text-left">
                      <StatusPill tone={status.tone}>{status.label}</StatusPill>
                    </th>
                    <td className="px-5 py-4 leading-relaxed">{status.meaning}</td>
                    <td className="px-5 py-4 leading-relaxed text-muted">{status.nextStep}</td>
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
