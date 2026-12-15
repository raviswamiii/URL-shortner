import { eyebrowClass } from "@/components/ui/styles";

type SectionHeadingProps = {
  /** Id of the h2, so the section can reference it with aria-labelledby. */
  id: string;
  eyebrow: string;
  title: string;
  description?: string;
  className?: string;
};

/** Eyebrow label, h2 and optional lead paragraph used at the top of page sections. */
export function SectionHeading({ id, eyebrow, title, description, className = "" }: SectionHeadingProps) {
  return (
    <div className={`max-w-2xl ${className}`}>
      <p className={eyebrowClass}>{eyebrow}</p>
      <h2 id={id} className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-[2.6rem]">
        {title}
      </h2>
      {description ? <p className="mt-4 text-lg leading-relaxed text-muted">{description}</p> : null}
    </div>
  );
}
