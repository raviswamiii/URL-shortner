/**
 * Plans shown on the Plans page.
 *
 * PLACEHOLDER VALUES: prices and limits have not been approved by the project owner.
 * Confirm them before launch. Nothing is billed: sign-up and payments do not exist yet.
 */
export type PlanName = "Free" | "Pro" | "Business";

export type Plan = {
  name: PlanName;
  /** Price in US dollars per month. */
  monthlyPrice: number;
  description: string;
  highlights: string[];
  /** The plan visually recommended on the page. Only one plan should set this. */
  recommended?: boolean;
};

export const plans: Plan[] = [
  {
    name: "Free",
    monthlyPrice: 0,
    description: "For trying it out and for personal links.",
    highlights: ["50 short links a month", "30 days of click analytics", "Custom back-halves", "QR codes"],
  },
  {
    name: "Pro",
    monthlyPrice: 12,
    description: "For creators and small teams who share links every day.",
    highlights: [
      "1,000 short links a month",
      "1 year of click analytics",
      "1 branded domain",
      "Editable destinations and link expiry",
    ],
    recommended: true,
  },
  {
    name: "Business",
    monthlyPrice: 39,
    description: "For teams running campaigns across many channels.",
    highlights: [
      "10,000 short links a month",
      "2 years of click analytics",
      "5 branded domains",
      "Up to 10 team members",
    ],
  },
];

/** Text for a limit, true for included, false for not included. */
export type ComparisonValue = string | boolean;

export type ComparisonRow = {
  feature: string;
  values: Record<PlanName, ComparisonValue>;
};

export const comparisonRows: ComparisonRow[] = [
  { feature: "Short links per month", values: { Free: "50", Pro: "1,000", Business: "10,000" } },
  { feature: "Analytics history", values: { Free: "30 days", Pro: "1 year", Business: "2 years" } },
  { feature: "Custom back-halves", values: { Free: true, Pro: true, Business: true } },
  { feature: "QR codes", values: { Free: true, Pro: true, Business: true } },
  { feature: "Editable destinations", values: { Free: false, Pro: true, Business: true } },
  { feature: "Link expiry", values: { Free: false, Pro: true, Business: true } },
  { feature: "Branded domains", values: { Free: false, Pro: "1", Business: "5" } },
  { feature: "Team members", values: { Free: "1", Pro: "1", Business: "Up to 10" } },
];
