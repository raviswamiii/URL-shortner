/**
 * Site navigation. The navbar, mobile menu and footer all read from here,
 * so adding or renaming a page only requires changing this file.
 *
 * The Legal pages (/privacy, /terms) are linked but not built yet.
 */
export type NavLink = {
  label: string;
  href: string;
};

export type NavGroup = {
  title: string;
  links: NavLink[];
};

const productLinks: NavLink[] = [
  { label: "Features", href: "/features" },
  { label: "Plans", href: "/plans" },
];

const companyLinks: NavLink[] = [
  { label: "About us", href: "/about" },
  { label: "Contact us", href: "/contact" },
];

export const mainNav: NavLink[] = [...productLinks, ...companyLinks];

/** In-page anchor of the hero's URL form, used by the "Shorten a link" buttons. */
export const shortenFormHref = "/#shorten";

export const footerNav: NavGroup[] = [
  { title: "Product", links: productLinks },
  { title: "Company", links: companyLinks },
  {
    title: "Legal",
    links: [
      { label: "Privacy policy", href: "/privacy" },
      { label: "Terms of service", href: "/terms" },
    ],
  },
];
