import type { Metadata } from "next";
import type { NavLink } from "@/config/navigation";
import { FeatureGroup } from "@/components/features/FeatureGroup";
import { CreateVisual, ManageVisual, TrackVisual } from "@/components/features/FeatureVisuals";
import { CallToAction } from "@/components/shared/CallToAction";
import type { IconItem } from "@/components/shared/IconCardGrid";
import { InPageNav } from "@/components/shared/InPageNav";
import { PageHeader } from "@/components/shared/PageHeader";
import {
  ChartIcon,
  CheckIcon,
  ClockIcon,
  GlobeIcon,
  LinkIcon,
  PencilIcon,
  QrCodeIcon,
  RepeatIcon,
} from "@/components/ui/icons";
import { highlightClass } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "Features",
  description: "Create readable short links, see how each one performs, and update them after they are shared.",
};

const sections: NavLink[] = [
  { label: "Create", href: "#create" },
  { label: "Track", href: "#track" },
  { label: "Manage", href: "#manage" },
];

const createItems: IconItem[] = [
  {
    title: "Custom back-halves",
    body: "Replace the random code with a word or phrase people can read, like /spring-sale.",
    Icon: PencilIcon,
  },
  {
    title: "Branded domains",
    body: "Publish links on a domain you own, such as go.yourbrand.com.",
    Icon: GlobeIcon,
  },
  {
    title: "QR codes",
    body: "Download a QR code for any link, ready for print, packaging and slides.",
    Icon: QrCodeIcon,
  },
];

const trackItems: IconItem[] = [
  {
    title: "Clicks and unique visitors",
    body: "See total clicks and the people behind them, by day, week or month.",
    Icon: ChartIcon,
  },
  {
    title: "Referrers",
    body: "Find out which sites, apps and posts sent people to your link.",
    Icon: LinkIcon,
  },
  {
    title: "Countries and devices",
    body: "Know where your visitors are and whether they clicked on a phone or a computer.",
    Icon: GlobeIcon,
  },
];

const manageItems: IconItem[] = [
  {
    title: "Editable destinations",
    body: "Change where a link points without reprinting or reposting it.",
    Icon: RepeatIcon,
  },
  {
    title: "Link expiry",
    body: "Set an end date so campaign links stop working when the campaign does.",
    Icon: ClockIcon,
  },
  {
    title: "Status at a glance",
    body: "Every link shows whether it is active, paused or expired.",
    Icon: CheckIcon,
  },
];

export default function FeaturesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Features"
        title={
          <>
            Make a link. Then <span className={highlightClass}>learn from it</span>.
          </>
        }
        description="Create readable short links, see how each one performs, and change them after they are out in the world."
      >
        <InPageNav links={sections} />
      </PageHeader>

      <FeatureGroup
        id="create"
        eyebrow="Create"
        title="Links people can read"
        description="Turn long, messy URLs into short links that say what they are."
        items={createItems}
        visual={<CreateVisual />}
      />
      <FeatureGroup
        id="track"
        eyebrow="Track"
        title="Know what each link did"
        description="Every short link collects its own numbers from the first click."
        items={trackItems}
        visual={<TrackVisual />}
        tinted
        reversed
      />
      <FeatureGroup
        id="manage"
        eyebrow="Manage"
        title="Change course without a new link"
        description="Update a link after it has been shared, and keep track of which links are still live."
        items={manageItems}
        visual={<ManageVisual />}
      />

      <CallToAction />
    </>
  );
}
