import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { highlightClass } from "@/components/ui/styles";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Acceptable use policy",
  description: `What you may and may not do with ${siteConfig.name} short links, branded domains and the API.`,
  path: "/acceptable-use",
});

const sections = [
  {
    id: "purpose",
    title: "Why this policy exists",
    content: (
      <p>
        Short links hide where they lead, so people have to be able to trust them. This policy lists what is not
        allowed on {siteConfig.name}, to keep visitors safe.
      </p>
    ),
  },
  {
    id: "prohibited",
    title: "What is not allowed",
    content: (
      <>
        <p>Do not create or share links that lead to, or are used for:</p>
        <ul>
          <li>Phishing, or pages that collect passwords or payment details under false pretences.</li>
          <li>Malware, viruses or unwanted software.</li>
          <li>Spam, including links sent in bulk to people who did not ask for them.</li>
          <li>Scams and fraud.</li>
          <li>Illegal content, including any content that sexually exploits children.</li>
          <li>Harassment, threats or hate directed at people.</li>
          <li>Pretending to be another person or organisation.</li>
          <li>Hiding a harmful destination behind a harmless-looking link.</li>
          <li>Content that infringes someone else&apos;s copyright or trademark.</li>
          <li>Chaining short links to avoid our safety checks.</li>
        </ul>
      </>
    ),
  },
  {
    id: "api",
    title: "API and automation",
    content: (
      <p>
        Do not use the API or scripts to create links in bulk for any of the purposes above, to get around rate
        limits, or to overload the service.
      </p>
    ),
  },
  {
    id: "branded-domains",
    title: "Branded domains",
    content: (
      <p>
        Connect only domains you own or are allowed to use, and do not use a domain to impersonate another brand.
      </p>
    ),
  },
  {
    id: "enforcement",
    title: "What happens if this policy is broken",
    content: (
      <p>
        We may disable links, show visitors a warning page, revoke API keys or close accounts. Serious cases may be
        reported to the authorities.
      </p>
    ),
  },
  {
    id: "reporting",
    title: "Report a harmful link",
    content: (
      <p>
        Found a {siteConfig.name} link that breaks these rules? Report it through the{" "}
        <Link href="/contact">contact page</Link> and choose &quot;Report a harmful link&quot;. Include the short link.
      </p>
    ),
  },
];

export default function AcceptableUsePage() {
  return (
    <LegalPage
      plainTitle="Acceptable use policy"
      title={
        <>
          Acceptable use <span className={highlightClass}>policy</span>
        </>
      }
      description={`What you may and may not do with ${siteConfig.name} short links, branded domains and the API.`}
      sections={sections}
    />
  );
}
