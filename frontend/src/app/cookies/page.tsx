import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { DataTable } from "@/components/shared/DataTable";
import { InlineCode } from "@/components/ui/Code";
import { highlightClass } from "@/components/ui/styles";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Cookie policy",
  description: `The cookies and browser storage ${siteConfig.name} uses, and how to manage them.`,
  path: "/cookies",
});

const sections = [
  {
    id: "overview",
    title: "Overview",
    content: (
      <p>
        {siteConfig.name} uses only the cookies and browser storage the website needs to work. We do not use
        advertising or cross-site tracking cookies.
      </p>
    ),
  },
  {
    id: "what-we-use",
    title: "What we use",
    content: (
      <DataTable
        caption="Cookies and browser storage used by the website"
        columns={["Name", "Type", "Purpose", "Kept for"]}
        rows={[
          [
            <InlineCode key="name">theme</InlineCode>,
            "Local storage",
            "Remembers whether you chose the light or dark theme.",
            "Until you clear it",
          ],
          [
            "Session cookie",
            "Essential cookie",
            "Keeps you signed in once accounts are available.",
            "Until you sign out",
          ],
        ]}
      />
    ),
  },
  {
    id: "short-links",
    title: "Opening a short link",
    content: (
      <p>
        Opening a short link does not set a cookie. The click details we record are described in the{" "}
        <Link href="/privacy">privacy policy</Link>.
      </p>
    ),
  },
  {
    id: "managing",
    title: "Managing cookies",
    content: (
      <p>
        You can clear or block cookies and local storage in your browser settings. Blocking the session cookie will
        stop you from signing in.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <p>
        Questions about cookies? Use the <Link href="/contact">contact page</Link>.
      </p>
    ),
  },
];

export default function CookiesPage() {
  return (
    <LegalPage
      plainTitle="Cookie policy"
      title={
        <>
          Cookie <span className={highlightClass}>policy</span>
        </>
      }
      description={`The cookies and browser storage ${siteConfig.name} uses, and how to manage them.`}
      sections={sections}
    />
  );
}
