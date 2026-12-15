import type { ReactNode } from "react";
import { DocLayout, type DocSection } from "@/components/shared/DocLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { siteConfig } from "@/config/site";

type LegalPageProps = {
  title: ReactNode;
  /** Plain-text title, used to name the section list for screen readers. */
  plainTitle: string;
  description: string;
  sections: DocSection[];
};

/** Date shown on every policy. Update it whenever a policy changes. */
const lastUpdated = "15 December 2026";

/** Shared layout for the legal pages: header, draft notice and a sectioned document. */
export function LegalPage({ title, plainTitle, description, sections }: LegalPageProps) {
  return (
    <>
      <PageHeader eyebrow="Legal" title={title} description={description}>
        <p className="text-sm font-medium text-muted">Last updated {lastUpdated}</p>
      </PageHeader>

      <DocLayout
        navLabel={`${plainTitle} sections`}
        sections={sections}
        intro={
          <p className="mb-10 rounded-2xl border-2 border-line bg-pink/40 px-5 py-4 text-sm leading-relaxed dark:bg-pink/15">
            <strong className="font-semibold">Draft.</strong> This policy will be reviewed before {siteConfig.name}{" "}
            launches, and the final version may differ.
          </p>
        }
      />
    </>
  );
}
