import Link from "next/link";
import { siteConfig } from "@/config/site";
import { ArrowRightIcon, GlobeIcon, LinkIcon } from "@/components/ui/icons";
import { BreakableUrl } from "@/components/ui/BreakableUrl";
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
  {
    title: "Add two DNS records",
    body: "A TXT record proves the domain is yours, and a CNAME record sends its visits to us.",
  },
  { title: "Shorten on your domain", body: "Once the domain is verified, new links can use it." },
];

const defaultLink = `${siteConfig.name.toLowerCase()}/launch`;
const brandedLink = "go.yourbrand.com/launch";

const dnsRecords = [
  [
    { label: "Type", value: "TXT" },
    { label: "Name", value: `_${siteConfig.name.toLowerCase()}-verify.go` },
    { label: "Value", value: "Shown in your dashboard" },
  ],
  [
    { label: "Type", value: "CNAME" },
    { label: "Name", value: "go" },
    { label: "Points to", value: "Shown in your dashboard" },
  ],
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
            <span className="min-w-0 wrap-anywhere">
              <BreakableUrl text={defaultLink} />
            </span>
          </p>

          <p className="mt-6 text-xs font-medium text-muted">With your domain</p>
          <p className="mt-2 flex items-center gap-2.5 rounded-2xl border-2 border-line bg-accent px-4 py-3.5 font-mono text-sm font-medium text-accent-contrast min-[360px]:text-base">
            <GlobeIcon width={18} height={18} className="shrink-0" />
            <span className="min-w-0 wrap-anywhere">
              <BreakableUrl text={brandedLink} />
            </span>
          </p>

          <div className="mt-8 rounded-2xl border-2 border-dashed border-line p-4">
            <p className="text-xs font-medium text-muted">The two DNS records you add</p>
            {/* Label/value rows on phones, where three columns don't fit; three columns from sm up. */}
            {dnsRecords.map((record, index) => (
              <dl
                key={record[0].value}
                className={`mt-3 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_auto_1fr] sm:gap-x-6 sm:gap-y-1 ${
                  index > 0 ? "border-t-2 border-dashed border-line-soft pt-3" : ""
                }`}
              >
                {record.map((field) => (
                  <div key={field.label} className="contents">
                    <dt className="text-xs text-muted sm:row-start-1">{field.label}</dt>
                    <dd className="min-w-0 break-words font-mono sm:row-start-2">{field.value}</dd>
                  </div>
                ))}
              </dl>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
