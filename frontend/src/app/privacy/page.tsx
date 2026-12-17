import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { highlightClass } from "@/components/ui/styles";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Privacy policy",
  description: `What information ${siteConfig.name} collects, how it is used and the choices you have.`,
  path: "/privacy",
});

const sections = [
  {
    id: "who-we-are",
    title: "Who we are",
    content: (
      <p>
        {siteConfig.name} is a link shortening service. This policy explains what information we collect when you use
        the website, create links, or open a short link someone else created.
      </p>
    ),
  },
  {
    id: "information-you-give",
    title: "Information you give us",
    content: (
      <ul>
        <li>Account details: your name, email address and password (stored only as a secure hash).</li>
        <li>Links you create: destination addresses, custom aliases, tags and expiry settings.</li>
        <li>Branded domains you connect to your account.</li>
        <li>Messages you send through the contact form.</li>
      </ul>
    ),
  },
  {
    id: "click-information",
    title: "Information collected when a link is opened",
    content: (
      <>
        <p>When anyone opens a short link, we record the following to provide analytics to the link&apos;s owner:</p>
        <ul>
          <li>The date and time of the click.</li>
          <li>The referring website, when the browser shares it.</li>
          <li>Approximate location (country or city), worked out from the IP address.</li>
          <li>Device language.</li>
          <li>Device type, operating system and browser.</li>
        </ul>
        <p>
          We do not show IP addresses to link owners, and the analytics never identify an individual visitor.
        </p>
        <p>
          Approximate location uses{" "}
          <a href="https://db-ip.com" rel="noopener noreferrer" target="_blank">
            IP Geolocation by DB-IP
          </a>
          .
        </p>
      </>
    ),
  },
  {
    id: "how-we-use-it",
    title: "How we use information",
    content: (
      <ul>
        <li>To run the service: create links, redirect visitors and show your analytics.</li>
        <li>To keep the service safe: detect spam, phishing, malware and abuse of the API.</li>
        <li>To reply to your messages and send important notices about your account.</li>
      </ul>
    ),
  },
  {
    id: "sharing",
    title: "Sharing",
    content: (
      <p>
        We do not sell personal information. We share it only with providers that host and run the service for us,
        or when the law requires it.
      </p>
    ),
  },
  {
    id: "retention",
    title: "How long we keep information",
    content: (
      <p>
        Click data is kept for up to 2 years, depending on your plan. Account information is kept while your account
        is open and deleted after you close it, except where the law requires us to keep it longer.
      </p>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    content: (
      <p>
        We use only the storage the website needs to work. The <Link href="/cookies">cookie policy</Link> lists it.
      </p>
    ),
  },
  {
    id: "security",
    title: "Security",
    content: (
      <p>
        Connections use HTTPS, passwords are stored as secure hashes, and access to stored data is limited to what is
        needed to run the service.
      </p>
    ),
  },
  {
    id: "your-rights",
    title: "Your rights",
    content: (
      <p>
        You can ask to see, correct, export or delete your personal information. Send your request through the{" "}
        <Link href="/contact">contact page</Link>.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    content: (
      <p>When this policy changes, we will update the date at the top and tell account holders about important changes.</p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <p>
        Questions about privacy? Use the <Link href="/contact">contact page</Link>.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      plainTitle="Privacy policy"
      title={
        <>
          Privacy <span className={highlightClass}>policy</span>
        </>
      }
      description={`What information ${siteConfig.name} collects, how it is used and the choices you have.`}
      sections={sections}
    />
  );
}
