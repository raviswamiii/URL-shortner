import type { ReactNode } from "react";

export type Step = {
  title: string;
  body: string;
  /** Optional extra content shown under the step, such as a DNS record table. */
  detail?: ReactNode;
};

type StepListProps = {
  steps: Step[];
  className?: string;
};

/** Numbered steps for a real sequence, where order matters. */
export function StepList({ steps, className = "" }: StepListProps) {
  return (
    <ol className={`space-y-6 ${className}`}>
      {steps.map((step, index) => (
        <li key={step.title} className="flex gap-4">
          <span
            aria-hidden="true"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-line bg-accent font-mono text-sm font-semibold text-accent-contrast"
          >
            {index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold">{step.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
            {step.detail ? <div className="mt-4">{step.detail}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
