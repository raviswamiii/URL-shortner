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
              className="inline-flex items-center rounded-lg border-2 border-line bg-surface px-3 py-1.5 text-sm font-semibold transition-colors hover:bg-accent hover:text-accent-contrast"
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
