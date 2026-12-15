import { faqGroups } from "@/content/faqs";
import { CallToAction } from "@/components/shared/CallToAction";
import { DocLayout } from "@/components/shared/DocLayout";
import { FaqList } from "@/components/shared/FaqList";
import { PageHeader } from "@/components/shared/PageHeader";
import { highlightClass } from "@/components/ui/styles";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "FAQ",
  description: "Answers to common questions about short links, analytics, branded domains, QR codes, plans and the API.",
  path: "/faq",
});

export default function FaqPage() {
  return (
    <>
      <PageHeader
        eyebrow="FAQ"
        title={
          <>
            Questions, <span className={highlightClass}>answered</span>
          </>
        }
        description="Everything people usually ask about short links, analytics, branded domains, QR codes, plans and the API."
      />

      <DocLayout
        navLabel="FAQ topics"
        sections={faqGroups.map((group) => ({
          id: group.id,
          title: group.title,
          content: <FaqList items={group.items} />,
        }))}
      />

      <CallToAction
        title="Still have a question?"
        description="Send us a message and we'll help you out."
        secondaryLink={{ label: "Contact us", href: "/contact" }}
      />
    </>
  );
}
