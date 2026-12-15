/**
 * Site navigation. The navbar, mobile menu and footer all read from here,
 * so adding or renaming a page only requires changing this file.
 *
 * Only the home page exists so far; the other routes are placeholders for future pages.
 */
export type NavLink = {
  label: string;
  href: string;
};

export type NavGroup = {
  title: string;
  links: NavLink[];
};

export const mainNav: NavLink[] = [
  { label: "Features", href: "/features" },
  { label: "Plans", href: "/plans" },
  { label: "Domain", href: "/domain" },
  { label: "Resources", href: "/resources" },
];

/** In-page anchor of the hero's URL form, used by the "Shorten a link" buttons. */
export const shortenFormHref = "/#shorten";

export const footerNav: NavGroup[] = [
  { title: "Product", links: mainNav },
  {
    title: "Legal",
    links: [
      { label: "Privacy policy", href: "/privacy" },
      { label: "Terms of service", href: "/terms" },
    ],
  },
];
