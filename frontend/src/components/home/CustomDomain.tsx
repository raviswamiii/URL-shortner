import Link from "next/link";
import { siteConfig } from "@/config/site";
import { DnsRecordTable } from "@/components/shared/DnsRecordTable";
import { StepList, type Step } from "@/components/shared/StepList";
import { ArrowRightIcon } from "@/components/ui/icons";
import { containerClass, eyebrowClass } from "@/components/ui/styles";

const steps: Step[] = [
  { title: "Add your domain", body: "Enter a domain or subdomain you own, such as go.yourbrand.com." },
  { title: "Add one DNS record", body: "Create the CNAME record we show you at your domain provider." },
  { title: "Shorten on your domain", body: "Once the record is verified, new links can use your domain." },
];

const defaultLink = `${siteConfig.name.toLowerCase()}/launch`;
const brandedLink = "go.yourbrand.com/launch";

export function CustomDomain() {
  return (
    <section aria-labelledby="domain-title" className="py-20 sm:py-24">
      <div className={`${containerClass} grid items-center gap-12 lg:grid-cols-2`}>
        <div>
          <p className={eyebrowClass}>Branded domains</p>
          <h2
            id="domain-title"
            className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-[2.6rem]"
          >
            Put your brand in every link
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-muted">
            Short links on your own domain are easier to trust and easier to remember.
          </p>

          <StepList steps={steps} className="mt-8" />

          <Link href="/plans" className="mt-8 inline-block font-semibold underline underline-offset-4">
            See which plans include branded domains
          </Link>
        </div>

        <div className="min-w-0 rounded-2xl border-2 border-line bg-lavender p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Default</p>
          <p className="mt-2 truncate rounded-xl border-2 border-line bg-surface px-4 py-3 font-mono text-base">
            {defaultLink}
          </p>

          <div aria-hidden="true" className="my-4 flex justify-center text-muted">
            <ArrowRightIcon className="rotate-90" />
          </div>

          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            With your domain
          </p>
          <p className="mt-2 truncate rounded-xl border-2 border-line bg-accent px-4 py-3 font-mono text-base font-medium text-accent-contrast">
            {brandedLink}
          </p>

          <div className="mt-6">
            <DnsRecordTable />
          </div>
        </div>
      </div>
    </section>
  );
}
