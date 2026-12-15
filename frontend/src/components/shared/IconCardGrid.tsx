import type { ComponentType } from "react";
import type { IconProps } from "@/components/ui/icons";

export type IconItem = {
  title: string;
  body: string;
  Icon: ComponentType<IconProps>;
};

type IconCardGridProps = {
  items: IconItem[];
  className?: string;
};

/** Grid of outlined cards, each with an icon tile, a title and a short description. */
export function IconCardGrid({ items, className = "" }: IconCardGridProps) {
  return (
    <ul className={`grid gap-5 sm:grid-cols-2 lg:grid-cols-3 ${className}`}>
      {items.map(({ title, body, Icon }) => (
        <li key={title} className="rounded-2xl border-2 border-line bg-surface p-6">
          <span className="inline-flex size-11 items-center justify-center rounded-xl border-2 border-line bg-lavender">
            <Icon />
          </span>
          <h3 className="mt-5 text-lg font-bold">{title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
        </li>
      ))}
    </ul>
  );
}
