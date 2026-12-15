import { CheckIcon } from "./icons";

/** Small lime square with a check, used to mark included items. Decorative unless a label is given. */
export function CheckMark({ label }: { label?: string }) {
  return (
    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-line bg-accent text-accent-contrast">
      <CheckIcon width={14} height={14} strokeWidth={3} />
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}

type CheckListProps = {
  items: string[];
  className?: string;
};

/** List with a check mark before each item. */
export function CheckList({ items, className = "" }: CheckListProps) {
  return (
    <ul className={`space-y-3 ${className}`}>
      {items.map((item) => (
        <li key={item} className="flex items-start gap-3 font-medium">
          <CheckMark />
          {item}
        </li>
      ))}
    </ul>
  );
}
