import { siteConfig } from "@/config/site";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { containerClass } from "@/components/ui/styles";

const terms = [
  { term: "Short link", definition: "A compact web address that sends visitors on to a longer one." },
  {
    term: "Back-half",
    definition: `The part of a short link after the domain, like /launch in ${siteConfig.name.toLowerCase()}/launch.`,
  },
  { term: "Destination", definition: "The long URL a short link opens." },
  { term: "Redirect", definition: "The instant hand-off from the short link to its destination." },
  { term: "Referrer", definition: "The site or app a visitor came from when they clicked." },
  { term: "Unique visitor", definition: "A person counted once, however many times they click." },
  { term: "Branded domain", definition: "A domain you own, used in place of the default short domain." },
  {
    term: "CNAME record",
    definition: "A DNS setting that points your subdomain at our service so it can serve your links.",
  },
  { term: "QR code", definition: "A scannable square that opens a link from a phone camera." },
];

/** Plain-language definitions of terms used across the site. */
export function Glossary() {
  return (
    <section id="glossary" aria-labelledby="glossary-title" className="scroll-mt-20 py-20 sm:py-24">
      <div className={containerClass}>
        <SectionHeading id="glossary-title" eyebrow="Glossary" title="Link terms, in plain words" />

        <dl className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {terms.map((item) => (
            <div key={item.term} className="rounded-2xl border-2 border-line bg-surface p-5">
              <dt className="font-display text-lg font-bold">{item.term}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-muted">{item.definition}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
