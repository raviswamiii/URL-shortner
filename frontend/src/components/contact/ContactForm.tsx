"use client";

import { useId } from "react";
import {
  FormStatus,
  SelectField,
  TextAreaField,
  TextField,
  formCardClass,
} from "@/components/forms/fields";
import { readField, useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { buttonClass } from "@/components/ui/styles";
import { isValidEmail } from "@/lib/email";

const topics = [
  "General question",
  "Plans and billing",
  "Branded domains",
  "API and developers",
  "Report a problem",
  "Report a harmful link",
] as const;

type Field = "name" | "email" | "message";

const fieldOrder: readonly Field[] = ["name", "email", "message"];
const MIN_MESSAGE_LENGTH = 10;

function validate(formData: FormData): FieldErrors<Field> {
  const name = readField(formData, "name");
  const email = readField(formData, "email");
  const message = readField(formData, "message");
  const errors: FieldErrors<Field> = {};

  if (!name) errors.name = "Enter your name.";
  if (!email) errors.email = "Enter your email address so we can reply.";
  else if (!isValidEmail(email)) errors.email = "Enter an email address like name@example.com.";
  if (message.length < MIN_MESSAGE_LENGTH) {
    errors.message = `Write a message of at least ${MIN_MESSAGE_LENGTH} characters.`;
  }
  return errors;
}

/**
 * Contact form. It validates every field; sending needs the backend, which doesn't exist yet,
 * so a valid form shows a message saying nothing was sent.
 */
export function ContactForm() {
  const { errors, isValidSubmit, handleSubmit, handleChange } = useValidatedForm(validate, fieldOrder);
  const titleId = useId();

  return (
    <form noValidate onSubmit={handleSubmit} onChange={handleChange} aria-labelledby={titleId} className={formCardClass}>
      <h2 id={titleId} className="text-2xl font-bold">
        Send a message
      </h2>
      <p className="mt-1 text-sm text-muted">All fields are required.</p>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <TextField label="Name" name="name" type="text" autoComplete="name" error={errors.name} />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          error={errors.email}
        />
      </div>

      <SelectField label="Topic" name="topic" options={topics} defaultValue={topics[0]} className="mt-5" />
      <TextAreaField label="Message" name="message" rows={6} error={errors.message} className="mt-5" />

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <button type="submit" className={buttonClass("primary")}>
          Send message
        </button>
        <FormStatus
          message={isValidSubmit ? "Your message looks good, but sending isn't live yet. Nothing was sent." : null}
        />
      </div>
    </form>
  );
}
