/**
 * Site navigation. The navbar, mobile menu, footer and sitemap all read from here,
 * so adding or renaming a page only requires changing this file.
 */
export type NavLink = {
  label: string;
  href: string;
};

export type NavGroup = {
  title: string;
  links: NavLink[];
};

const features: NavLink = { label: "Features", href: "/features" };
const howItWorks: NavLink = { label: "How it works", href: "/how-it-works" };
const plans: NavLink = { label: "Plans", href: "/plans" };
const apiDocs: NavLink = { label: "API docs", href: "/api-docs" };
const about: NavLink = { label: "About us", href: "/about" };
const contact: NavLink = { label: "Contact us", href: "/contact" };
const faq: NavLink = { label: "FAQ", href: "/faq" };

/**
 * Links in the navbar and mobile menu, kept short so the bar stays uncluttered.
 * How it works, API docs and FAQ are in the footer and linked from related page sections.
 */
export const mainNav: NavLink[] = [features, plans, about, contact];

export const legalLinks: NavLink[] = [
  { label: "Privacy policy", href: "/privacy" },
  { label: "Terms and conditions", href: "/terms" },
  { label: "Cookie policy", href: "/cookies" },
  { label: "Acceptable use policy", href: "/acceptable-use" },
];

export const footerNav: NavGroup[] = [
  { title: "Product", links: [features, howItWorks, plans, apiDocs] },
  { title: "Company", links: [about, contact, faq] },
  { title: "Legal", links: legalLinks },
];

/** In-page anchor of the hero's URL form, used by the "Shorten a link" buttons. */
export const shortenFormHref = "/#shorten";

export const loginHref = "/login";
export const registerHref = "/register";
export const dashboardHref = "/dashboard";
