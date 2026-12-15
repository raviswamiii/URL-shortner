import { siteConfig } from "@/config/site";

export type Faq = {
  question: string;
  answer: string;
};

/** Shown on the home page and repeated on the Resources page. */
export const generalFaqs: Faq[] = [
  {
    question: "What is a short link?",
    answer: `A short link is a compact web address, like ${siteConfig.name.toLowerCase()}/launch, that sends visitors to a longer URL. It is easier to share and fits anywhere.`,
  },
  {
    question: "Can I choose what my short link says?",
    answer: "Yes. Keep the generated code or set a custom back-half, as long as it isn't already taken.",
  },
  {
    question: "Can I use my own domain?",
    answer:
      "Yes, on the Pro and Business plans. Add a domain you own, create one DNS record, and your links can use it.",
  },
  {
    question: "What do the analytics show?",
    answer: "Clicks, unique visitors, trends over time, referrers, countries and devices for each link.",
  },
  {
    question: "Do my links expire?",
    answer: "Only if you set an expiry date. Links without one keep working.",
  },
];

/** Extra questions shown only on the Resources page. */
export const resourceFaqs: Faq[] = [
  {
    question: "Can I change where a link points after sharing it?",
    answer:
      "Yes, on plans with editable destinations. The short link stays the same; only the page it opens changes.",
  },
  {
    question: "Do QR codes still work after I edit a link?",
    answer:
      "Yes. A QR code points to the short link, not the destination, so it keeps working when you change where the link goes.",
  },
  {
    question: "Is there a free plan?",
    answer: "Yes. The Free plan covers personal use. The Plans page compares what each plan includes.",
  },
];
