import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { highlightClass } from "@/components/ui/styles";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Terms and conditions",
  description: `The terms that apply when you use ${siteConfig.name}, its short links, branded domains and API.`,
  path: "/terms",
});

const sections = [
  {
    id: "agreement",
    title: "Agreement",
    content: (
      <p>
        By using {siteConfig.name} you agree to these terms, the <Link href="/privacy">privacy policy</Link> and the{" "}
        <Link href="/acceptable-use">acceptable use policy</Link>. If you do not agree, do not use the service.
      </p>
    ),
  },
  {
    id: "accounts",
    title: "Accounts",
    content: (
      <p>
        Give accurate details when you register and keep your password private. You are responsible for everything
        done with your account and its API keys.
      </p>
    ),
  },
  {
    id: "using-the-service",
    title: "Using the service",
    content: (
      <p>
        Use {siteConfig.name} only for lawful purposes and as the{" "}
        <Link href="/acceptable-use">acceptable use policy</Link> describes. Do not try to disrupt the service or get
        around its limits.
      </p>
    ),
  },
  {
    id: "your-content",
    title: "Your links and content",
    content: (
      <p>
        You keep ownership of the links and content you add. You give us permission to store them and redirect
        visitors as needed to run the service. You are responsible for where your links point.
      </p>
    ),
  },
  {
    id: "plans",
    title: "Plans and payments",
    content: (
      <p>
        Paid plans are billed in advance for each billing period. Plan features and limits are listed on the{" "}
        <Link href="/plans">Plans page</Link>. If you downgrade, features your new plan doesn&apos;t include stop
        working.
      </p>
    ),
  },
  {
    id: "branded-domains",
    title: "Branded domains",
    content: (
      <p>
        You may connect only domains you own or are allowed to use. You are responsible for their DNS settings and
        renewal. Links on a domain stop working if its DNS records are removed.
      </p>
    ),
  },
  {
    id: "api",
    title: "API use",
    content: (
      <p>
        Keep API keys secret and stay within the rate limits. We may revoke keys that are leaked or used to break
        these terms.
      </p>
    ),
  },
  {
    id: "suspension",
    title: "Suspension and termination",
    content: (
      <p>
        We may disable links or suspend accounts that break these terms or the acceptable use policy. You can close
        your account at any time.
      </p>
    ),
  },
  {
    id: "availability",
    title: "Availability",
    content: (
      <p>
        We work to keep links redirecting reliably, but we cannot promise the service will always be available or
        free of errors.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Disclaimers and liability",
    content: (
      <p>
        The service is provided &quot;as is&quot;. To the extent the law allows, we are not liable for indirect or
        consequential losses arising from your use of the service.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to these terms",
    content: (
      <p>
        We may update these terms. We will change the date at the top and tell account holders about important
        changes before they take effect.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <p>
        Questions about these terms? Use the <Link href="/contact">contact page</Link>.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      plainTitle="Terms and conditions"
      title={
        <>
          Terms and <span className={highlightClass}>conditions</span>
        </>
      }
      description={`The terms that apply when you use ${siteConfig.name}, its short links, branded domains and API.`}
      sections={sections}
    />
  );
}
