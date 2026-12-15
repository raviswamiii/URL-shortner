import type { NavLink } from "@/config/navigation";

/** Row of jump links to sections further down the same page (hrefs are "#section-id"). */
export function InPageNav({ links }: { links: NavLink[] }) {
  return (
    <nav aria-label="On this page">
      <ul className="flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.href}>
            <a
              href={link.href}
              className="inline-flex items-center rounded-full border-2 border-line bg-surface px-4 py-1.5 text-sm font-semibold shadow-hard-sm transition-[translate,box-shadow,background-color] duration-150 hover:-translate-y-0.5 hover:bg-accent hover:text-accent-contrast hover:shadow-hard"
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
