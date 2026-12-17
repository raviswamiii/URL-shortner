import { siteConfig } from "@/config/site";

export type Faq = {
  question: string;
  answer: string;
};

export type FaqGroup = {
  /** Anchor id on the FAQ page. */
  id: string;
  title: string;
  items: Faq[];
};

const shortName = siteConfig.name.toLowerCase();

const whatIsShortLink: Faq = {
  question: "What is a short link?",
  answer: `A short link is a compact web address, like ${shortName}/launch, that sends visitors to a longer URL. It is easier to share and fits anywhere.`,
};
const howRedirectWorks: Faq = {
  question: "What happens when someone opens a short link?",
  answer: `${siteConfig.name} looks up the link, records the click for your analytics and sends the visitor straight on to the destination.`,
};
const whichUrls: Faq = {
  question: "Which addresses can I shorten?",
  answer: "Any full web address that starts with http:// or https://, as long as it follows the Acceptable use policy.",
};
const chooseAlias: Faq = {
  question: "Can I choose what my short link says?",
  answer: "Yes. Keep the generated code or set a custom alias, as long as it isn't already taken.",
};
const editDestination: Faq = {
  question: "Can I change where a link points after sharing it?",
  answer: "Yes, on plans with editable destinations. The short link stays the same; only the page it opens changes.",
};
const linkExpiry: Faq = {
  question: "Do my links expire?",
  answer: "Only if you choose. Links can never expire, expire after 90 days, or expire on a date you pick.",
};
const deleteLink: Faq = {
  question: "What happens when a link expires or is deleted?",
  answer: "It stops redirecting. Visitors see a clear message instead of reaching the old destination.",
};
const organiseLinks: Faq = {
  question: "How do I keep track of many links?",
  answer: "Add tags to your links, then search, filter and sort your list to find any link quickly.",
};
const analyticsShown: Faq = {
  question: "What do the analytics show?",
  answer:
    "Clicks over time, referrers, approximate location, device language, device type, operating system, browser, and the days and times people click most.",
};
const analyticsHistory: Faq = {
  question: "How long is click data kept?",
  answer: "Up to 2 years, depending on your plan. The Plans page lists the history included in each plan.",
};
const locationAccuracy: Faq = {
  question: "How exact is the location data?",
  answer: "It is approximate, usually country or city level. It never identifies a person or a street address.",
};
const ownDomain: Faq = {
  question: "Can I use my own domain?",
  answer:
    "Yes, on the Pro and Business plans. Add a domain or subdomain you own and create two DNS records: one proves it is yours, the other sends its visits to us. Your links can use it once it is verified.",
};
const qrAfterEdit: Faq = {
  question: "Do QR codes still work after I edit a link?",
  answer:
    "Yes. A QR code points to the short link, not the destination, so it keeps working when you change where the link goes.",
};
const freePlan: Faq = {
  question: "Is there a free plan?",
  answer: "Yes. The Free plan covers personal use. The Plans page compares what each plan includes.",
};
const apiAvailable: Faq = {
  question: "Is there an API?",
  answer:
    "Yes. Developers can create and manage links and read click statistics with an API key. The API documentation explains how.",
};

/** All questions, grouped, for the FAQ page. */
export const faqGroups: FaqGroup[] = [
  { id: "basics", title: "The basics", items: [whatIsShortLink, howRedirectWorks, whichUrls] },
  {
    id: "managing-links",
    title: "Creating and managing links",
    items: [chooseAlias, editDestination, linkExpiry, deleteLink, organiseLinks],
  },
  { id: "analytics", title: "Analytics", items: [analyticsShown, analyticsHistory, locationAccuracy] },
  { id: "domains-qr", title: "Branded domains and QR codes", items: [ownDomain, qrAfterEdit] },
  { id: "plans-api", title: "Plans and API", items: [freePlan, apiAvailable] },
];

/** A short selection shown on the home and Contact pages, with a link to the full FAQ. */
export const generalFaqs: Faq[] = [whatIsShortLink, chooseAlias, ownDomain, analyticsShown, linkExpiry];
