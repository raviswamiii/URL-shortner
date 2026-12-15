import type { Metadata } from "next";
import { DomainStatusGuide } from "@/components/domain/DomainStatusGuide";
import { CallToAction } from "@/components/shared/CallToAction";
import { DnsRecordTable } from "@/components/shared/DnsRecordTable";
import { IconCardGrid, type IconItem } from "@/components/shared/IconCardGrid";
import { InPageNav } from "@/components/shared/InPageNav";
import { PageHeader } from "@/components/shared/PageHeader";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { StepList, type Step } from "@/components/shared/StepList";
import { CheckList } from "@/components/ui/CheckList";
import { CheckIcon, GlobeIcon, LinkIcon } from "@/components/ui/icons";
import { containerClass, highlightClass } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "Domain",
  description: "Publish your short links on a domain you own. Connect it with one DNS record.",
};

const sections = [
  { label: "Why it matters", href: "#benefits" },
  { label: "Setup", href: "#setup" },
  { label: "Domain status", href: "#status" },
];

const benefits: IconItem[] = [
  {
    title: "Recognised at a glance",
    body: "People see your brand in the link itself, before they open it.",
    Icon: GlobeIcon,
  },
  {
    title: "Consistent everywhere",
    body: "Posts, emails, ads and QR codes all carry the same domain.",
    Icon: LinkIcon,
  },
  {
    title: "Your website stays put",
    body: "Use a subdomain such as go.yourbrand.com and leave your main site untouched.",
    Icon: CheckIcon,
  },
];

const setupSteps: Step[] = [
  {
    title: "Add your domain",
    body: "Enter a domain or subdomain you own, such as go.yourbrand.com.",
  },
  {
    title: "Add one DNS record",
    body: "At your domain provider, create this CNAME record. The exact value is shown in your dashboard.",
    detail: <DnsRecordTable />,
  },
  {
    title: "Shorten on your domain",
    body: "Once the record is verified, choose your domain when you create a link.",
  },
];

const beforeYouStart = [
  "You own the domain and can edit its DNS settings.",
  "The subdomain is not already used for anything else.",
  "You keep the DNS record in place. Removing it stops links on that domain from working.",
];

export default function DomainPage() {
  return (
    <>
      <PageHeader
        eyebrow="Branded domains"
        title={
          <>
            Short links on <span className={highlightClass}>your domain</span>
          </>
        }
        description="Publish every short link on a domain you own, so people see your name before they click. Included in the Pro and Business plans."
      >
        <InPageNav links={sections} />
      </PageHeader>

      <section id="benefits" aria-labelledby="benefits-title" className="scroll-mt-20 py-20 sm:py-24">
        <div className={containerClass}>
          <SectionHeading id="benefits-title" eyebrow="Why it matters" title="Your name, in every link you share" />
          <IconCardGrid items={benefits} className="mt-10" />
        </div>
      </section>

      <section
        id="setup"
        aria-labelledby="setup-title"
        className="scroll-mt-20 border-y-2 border-line bg-lavender-soft py-20 sm:py-24"
      >
        <div className={`${containerClass} grid gap-12 lg:grid-cols-[1.2fr_0.8fr]`}>
          <div className="min-w-0">
            <SectionHeading id="setup-title" eyebrow="Setup" title="Connect a domain in three steps" />
            <StepList steps={setupSteps} className="mt-10 max-w-xl" />
          </div>

          <aside
            aria-labelledby="checklist-title"
            className="self-start rounded-2xl border-2 border-line bg-surface p-6 sm:p-7"
          >
            <h3 id="checklist-title" className="text-lg font-bold">
              Before you start
            </h3>
            <CheckList items={beforeYouStart} className="mt-5 text-sm" />
          </aside>
        </div>
      </section>

      <DomainStatusGuide />

      <CallToAction
        title="Ready to use your own domain?"
        description="Branded domains are included in the Pro and Business plans."
      />
    </>
  );
}
