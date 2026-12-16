"use client";

import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { ChevronDownIcon } from "@/components/ui/icons";

/** Exported for custom controls (tag input, alias checker) that must match these fields. */
export const labelClass = "block text-sm font-semibold";
export const controlClass =
  "mt-2 w-full rounded-xl border-2 border-line bg-surface px-4 py-3 text-base text-foreground placeholder:text-muted transition-shadow focus:shadow-hard-sm aria-invalid:bg-pink/20";

/** Square marker + text, shared by error and result messages. */
function MarkedText({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  return (
    <span className="inline-flex items-start gap-2">
      <span
        aria-hidden="true"
        className={`mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-line ${
          tone === "error" ? "bg-pink" : "bg-accent"
        }`}
      />
      {children}
    </span>
  );
}

/** Ids and aria attributes linking a control to its hint and error message. */
function useFieldIds(name: string, hint?: string, error?: string) {
  const baseId = `${useId()}-${name}`;
  const hintId = `${baseId}-hint`;
  const errorId = `${baseId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return { id: baseId, hintId, errorId, describedBy };
}

function FieldMessages({ hint, hintId, error, errorId }: { hint?: string; hintId: string; error?: string; errorId: string }) {
  return (
    <>
      {hint ? (
        <p id={hintId} className="mt-2 text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-2 text-sm">
          <MarkedText tone="error">{error}</MarkedText>
        </p>
      ) : null}
    </>
  );
}

type FieldBaseProps = {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  className?: string;
};

export function TextField({
  label,
  name,
  error,
  hint,
  className,
  ...inputProps
}: FieldBaseProps & Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "className">) {
  const { id, hintId, errorId, describedBy } = useFieldIds(name, hint, error);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={controlClass}
        {...inputProps}
      />
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
}

export function TextAreaField({
  label,
  name,
  error,
  hint,
  className,
  ...textareaProps
}: FieldBaseProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "name" | "className">) {
  const { id, hintId, errorId, describedBy } = useFieldIds(name, hint, error);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`${controlClass} resize-y`}
        {...textareaProps}
      />
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
}

export function SelectField({
  label,
  name,
  options,
  className,
  ...selectProps
}: Omit<FieldBaseProps, "error" | "hint"> & {
  /** Plain strings are both value and label; use { value, label } when they differ. */
  options: readonly (string | { value: string; label: string })[];
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, "name" | "className">) {
  const { id } = useFieldIds(name);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <select id={id} name={name} className={`${controlClass} appearance-none pr-12`} {...selectProps}>
          {options.map((option) =>
            typeof option === "string" ? (
              <option key={option}>{option}</option>
            ) : (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ),
          )}
        </select>
        <ChevronDownIcon
          width={18}
          height={18}
          className="pointer-events-none absolute top-1/2 right-4 mt-1 -translate-y-1/2"
        />
      </div>
    </div>
  );
}

export function CheckboxField({
  label,
  name,
  error,
  className,
  ...inputProps
}: Omit<FieldBaseProps, "label" | "hint"> & {
  /** Label content; may contain links. */
  label: ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "className" | "type">) {
  const { id, errorId, describedBy } = useFieldIds(name, undefined, error);
  return (
    <div className={className}>
      <div className="flex items-start gap-3">
        <input
          id={id}
          name={name}
          type="checkbox"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className="mt-0.5 size-5 shrink-0 cursor-pointer rounded-md border-2 border-line accent-accent"
          {...inputProps}
        />
        <label htmlFor={id} className="text-sm leading-relaxed">
          {label}
        </label>
      </div>
      <FieldMessages hintId="" error={error} errorId={errorId} />
    </div>
  );
}

/** Polite live region for the form's overall result, announced by screen readers. */
export function FormStatus({
  message,
  tone = "success",
}: {
  message: string | null;
  tone?: "error" | "success";
}) {
  return (
    <p role="status" aria-live="polite" className="text-sm">
      {message ? <MarkedText tone={tone}>{message}</MarkedText> : null}
    </p>
  );
}

/** Outlined card that frames a form; its hard shadow marks it as the page's main interactive element. */
export const formCardClass = "rounded-3xl border-2 border-line bg-surface p-6 shadow-hard-lg sm:p-8";
