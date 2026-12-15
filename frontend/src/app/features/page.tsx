import Link from "next/link";
import type { NavLink } from "@/config/navigation";
import { FeatureGroup } from "@/components/features/FeatureGroup";
import { ApiVisual, CreateVisual, ManageVisual, TrackVisual } from "@/components/features/FeatureVisuals";
import { CallToAction } from "@/components/shared/CallToAction";
import type { IconItem } from "@/components/shared/IconCardGrid";
import { InPageNav } from "@/components/shared/InPageNav";
import { PageHeader } from "@/components/shared/PageHeader";
import {
  ChartIcon,
  ClockIcon,
  CodeIcon,
  DeviceIcon,
  GlobeIcon,
  KeyIcon,
  LinkIcon,
  PencilIcon,
  QrCodeIcon,
  RepeatIcon,
  TagIcon,
} from "@/components/ui/icons";
import { buttonClass, highlightClass } from "@/components/ui/styles";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Features",
  description:
    "Create branded short links and QR codes, track every click, manage links after sharing and automate it all with the API.",
  path: "/features",
});

const sections: NavLink[] = [
  { label: "Create", href: "#create" },
  { label: "Track", href: "#track" },
  { label: "Manage", href: "#manage" },
  { label: "API", href: "#api" },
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
    title: "Clicks over time",
    body: "See clicks by day, week or month for up to 2 years, and the days and times people click most.",
    Icon: ChartIcon,
  },
  {
    title: "Referrers",
    body: "Find out which sites, apps and posts sent people to your link.",
    Icon: LinkIcon,
  },
  {
    title: "Location and language",
    body: "See the approximate country and city of each click and the language set on the device.",
    Icon: GlobeIcon,
  },
  {
    title: "Devices",
    body: "Know whether people clicked on a phone, tablet or computer, and which operating system and browser they used.",
    Icon: DeviceIcon,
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
    body: "Choose when a link stops working: never, after 90 days, or on a date you pick.",
    Icon: ClockIcon,
  },
  {
    title: "Tags and search",
    body: "Tag links by campaign or channel, then search, filter and sort to find any link fast.",
    Icon: TagIcon,
  },
];

const apiItems: IconItem[] = [
  {
    title: "Create and manage links",
    body: "Create, update and delete short links from your own apps and scripts.",
    Icon: CodeIcon,
  },
  {
    title: "Read click statistics",
    body: "Pull the same numbers you see in the dashboard into your own reports.",
    Icon: ChartIcon,
  },
  {
    title: "Secure API keys",
    body: "Authenticate with API keys you can create and revoke at any time.",
    Icon: KeyIcon,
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
        description="Update a link after it has been shared, and keep a growing list of links organised."
        items={manageItems}
        visual={<ManageVisual />}
      />
      <FeatureGroup
        id="api"
        eyebrow="API"
        title="Automate it with the API"
        description="Everything you do in the dashboard, available from your own code."
        items={apiItems}
        visual={<ApiVisual />}
        tinted
        reversed
        action={
          <Link href="/api-docs" className={buttonClass("secondary", "sm")}>
            Read the API docs
          </Link>
        }
      />

      <div className="pt-24 sm:pt-28">
        <CallToAction />
      </div>
    </>
  );
}
