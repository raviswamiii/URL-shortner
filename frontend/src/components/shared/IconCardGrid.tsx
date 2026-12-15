import type { ComponentType } from "react";
import type { IconProps } from "@/components/ui/icons";
import { cardClass, cardHoverClass, tintClasses } from "@/components/ui/styles";

export type IconItem = {
  title: string;
  body: string;
  Icon: ComponentType<IconProps>;
};

type IconCardGridProps = {
  items: IconItem[];
  className?: string;
};

/** Grid of outlined cards, each with a tinted icon tile, a title and a short description. */
export function IconCardGrid({ items, className = "" }: IconCardGridProps) {
  return (
    <ul className={`grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6 ${className}`}>
      {items.map(({ title, body, Icon }, index) => (
        <li key={title} className={`reveal min-w-0 p-6 shadow-hard ${cardClass} ${cardHoverClass}`}>
          <span
            className={`inline-flex size-12 items-center justify-center rounded-2xl border-2 border-line ${
              tintClasses[index % tintClasses.length]
            }`}
          >
            <Icon />
          </span>
          <h3 className="mt-6 text-lg font-bold">{title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
        </li>
      ))}
    </ul>
  );
}
