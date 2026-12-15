"use client";

import { useId, useState, type FormEvent } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { isValidEmail } from "@/lib/email";

const topics = [
  "General question",
  "Plans and billing",
  "Branded domains",
  "Report a problem",
  "Report a harmful link",
];

type Field = "name" | "email" | "message";
type FieldErrors = Partial<Record<Field, string>>;

const MIN_MESSAGE_LENGTH = 10;

/** Fields in the order they appear, so focus moves to the first one with an error. */
const fieldOrder: Field[] = ["name", "email", "message"];

function validate(formData: FormData): FieldErrors {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const errors: FieldErrors = {};

  if (!name) errors.name = "Enter your name.";
  if (!email) errors.email = "Enter your email address so we can reply.";
  else if (!isValidEmail(email)) errors.email = "Enter an email address like name@example.com.";
  if (message.length < MIN_MESSAGE_LENGTH) {
    errors.message = `Write a message of at least ${MIN_MESSAGE_LENGTH} characters.`;
  }

  return errors;
}

const labelClass = "block text-sm font-semibold";
const controlClass =
  "mt-2 w-full rounded-xl border-2 border-line bg-surface px-4 py-3 text-base text-foreground placeholder:text-muted transition-shadow focus:shadow-hard-sm aria-invalid:bg-pink/20";

function ErrorMessage({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-2 flex items-start gap-2 text-sm">
      <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-[3px] border-2 border-line bg-pink" />
      {message}
    </p>
  );
}

/**
 * Contact form. It validates every field; sending needs the backend, which doesn't exist yet,
 * so a valid form shows a message saying nothing was sent.
 */
export function ContactForm() {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isReadyToSend, setIsReadyToSend] = useState(false);
  const id = useId();
  const fieldId = (field: string) => `${id}-${field}`;
  const errorId = (field: Field) => `${id}-${field}-error`;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const nextErrors = validate(new FormData(form));
    setErrors(nextErrors);

    const firstInvalid = fieldOrder.find((field) => nextErrors[field]);
    if (firstInvalid) {
      setIsReadyToSend(false);
      const element = form.elements.namedItem(firstInvalid);
      if (element instanceof HTMLElement) element.focus();
      return;
    }
    setIsReadyToSend(true);
  }

  /** Clear a field's error, and the result message, as soon as the visitor edits the form. */
  function handleChange(event: FormEvent<HTMLFormElement>) {
    const target = event.target as HTMLInputElement;
    const field = target.name as Field;
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
    if (isReadyToSend) setIsReadyToSend(false);
  }

  function describedBy(field: Field) {
    return errors[field] ? errorId(field) : undefined;
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      onChange={handleChange}
      aria-labelledby={fieldId("title")}
      className="rounded-2xl border-2 border-line bg-surface p-6 shadow-hard sm:p-8"
    >
      <h2 id={fieldId("title")} className="text-2xl font-bold">
        Send a message
      </h2>
      <p className="mt-1 text-sm text-muted">All fields are required.</p>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={fieldId("name")} className={labelClass}>
            Name
          </label>
          <input
            id={fieldId("name")}
            name="name"
            type="text"
            autoComplete="name"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy("name")}
            className={controlClass}
          />
          <ErrorMessage id={errorId("name")} message={errors.name} />
        </div>

        <div>
          <label htmlFor={fieldId("email")} className={labelClass}>
            Email
          </label>
          <input
            id={fieldId("email")}
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={describedBy("email")}
            className={controlClass}
          />
          <ErrorMessage id={errorId("email")} message={errors.email} />
        </div>
      </div>

      <div className="mt-5">
        <label htmlFor={fieldId("topic")} className={labelClass}>
          Topic
        </label>
        <div className="relative">
          <select
            id={fieldId("topic")}
            name="topic"
            defaultValue={topics[0]}
            className={`${controlClass} appearance-none pr-12`}
          >
            {topics.map((topic) => (
              <option key={topic}>{topic}</option>
            ))}
          </select>
          <ChevronDownIcon
            width={18}
            height={18}
            className="pointer-events-none absolute top-1/2 right-4 mt-1 -translate-y-1/2"
          />
        </div>
      </div>

      <div className="mt-5">
        <label htmlFor={fieldId("message")} className={labelClass}>
          Message
        </label>
        <textarea
          id={fieldId("message")}
          name="message"
          rows={6}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={describedBy("message")}
          className={`${controlClass} resize-y`}
        />
        <ErrorMessage id={errorId("message")} message={errors.message} />
      </div>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <button type="submit" className={buttonClass("primary")}>
          Send message
        </button>
        <p role="status" aria-live="polite" className="text-sm">
          {isReadyToSend && (
            <span className="inline-flex items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-1.5 size-2.5 shrink-0 rounded-[3px] border-2 border-line bg-accent"
              />
              Your message looks good, but sending isn&apos;t live yet. Nothing was sent.
            </span>
          )}
        </p>
      </div>
    </form>
  );
}
