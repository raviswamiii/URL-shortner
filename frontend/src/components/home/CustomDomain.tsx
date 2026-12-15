import Link from "next/link";
import { siteConfig } from "@/config/site";
import { ArrowRightIcon, GlobeIcon, LinkIcon } from "@/components/ui/icons";
import { StepList } from "@/components/shared/StepList";
import {
  cardClass,
  containerClass,
  sectionLeadClass,
  sectionSpacingClass,
  sectionTitleClass,
  textLinkClass,
} from "@/components/ui/styles";

const steps = [
  { title: "Add your domain", body: "Enter a domain or subdomain you own, such as go.yourbrand.com." },
  { title: "Add one DNS record", body: "Create the CNAME record we show you at your domain provider." },
  { title: "Shorten on your domain", body: "Once the record is verified, new links can use your domain." },
];

const defaultLink = `${siteConfig.name.toLowerCase()}/launch`;
const brandedLink = "go.yourbrand.com/launch";

const dnsRecord = [
  { label: "Type", value: "CNAME" },
  { label: "Name", value: "go" },
  { label: "Points to", value: "Shown in your dashboard" },
];

export function CustomDomain() {
  return (
    <section aria-labelledby="domain-title" className={`border-t border-line-soft ${sectionSpacingClass}`}>
      <div className={`${containerClass} grid items-center gap-10 lg:grid-cols-2 lg:gap-16`}>
        <div className="reveal">
          <h2 id="domain-title" className={sectionTitleClass}>
            Put your brand in every link
          </h2>
          <p className={sectionLeadClass}>Short links on your own domain are easier to trust and easier to remember.</p>

          <StepList steps={steps} className="mt-10" />

          <Link href="/plans" className={`mt-10 ${textLinkClass}`}>
            See which plans include branded domains
            <ArrowRightIcon width={16} height={16} />
          </Link>
        </div>

        <div className={`reveal min-w-0 p-6 sm:p-8 ${cardClass} shadow-hard-lg`}>
          <p className="text-xs font-medium text-muted">Before</p>
          <p className="mt-2 flex items-center gap-2.5 rounded-2xl border-2 border-line bg-lavender px-4 py-3.5 font-mono text-sm text-muted">
            <LinkIcon width={16} height={16} className="shrink-0" />
            <span className="truncate">{defaultLink}</span>
          </p>

          <p className="mt-6 text-xs font-medium text-muted">With your domain</p>
          <p className="mt-2 flex items-center gap-2.5 rounded-2xl border-2 border-line bg-accent px-4 py-3.5 font-mono text-base font-medium text-accent-contrast">
            <GlobeIcon width={18} height={18} className="shrink-0" />
            <span className="truncate">{brandedLink}</span>
          </p>

          <div className="mt-8 rounded-2xl border-2 border-dashed border-line p-4">
            <p className="text-xs font-medium text-muted">The one DNS record you add</p>
            <dl className="mt-3 grid grid-cols-[auto_auto_1fr] gap-x-6 gap-y-1 text-sm">
              {dnsRecord.map((field) => (
                <div key={field.label} className="contents">
                  <dt className="row-start-1 text-xs text-muted">{field.label}</dt>
                  <dd className="row-start-2 truncate font-mono">{field.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
