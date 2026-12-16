"use client";

import { useId, useState, type FormEvent } from "react";
import {
  FormStatus,
  SelectField,
  TextAreaField,
  TextField,
  formCardClass,
} from "@/components/forms/fields";
import { readField, useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { buttonClass } from "@/components/ui/styles";
import { sendContactMessage } from "@/lib/contact";
import { isValidEmail } from "@/lib/email";

// Keep in step with `ContactTopic` in backend/app/schemas.py: the backend rejects other topics.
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
// Same limits as the backend (backend/app/models.py and schemas.py).
const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 255;
const MIN_MESSAGE_LENGTH = 10;
const MAX_MESSAGE_LENGTH = 5000;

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

type SendResult = { tone: "success" | "error"; message: string };

/** Contact form. A valid message is sent to the backend, which stores it for the team. */
export function ContactForm() {
  const titleId = useId();
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);
  // Changing the key remounts the fields, which clears them after a message is sent.
  const [fieldsKey, setFieldsKey] = useState(0);

  const { errors, handleSubmit, handleChange } = useValidatedForm(validate, fieldOrder, async (formData) => {
    if (sending) return;
    setSending(true);
    setResult(null);

    const email = readField(formData, "email");
    try {
      await sendContactMessage({
        name: readField(formData, "name"),
        email,
        topic: readField(formData, "topic"),
        message: readField(formData, "message"),
      });
      setFieldsKey((key) => key + 1);
      setResult({ tone: "success", message: `Message sent. We'll reply to ${email}.` });
    } catch (error) {
      setResult({
        tone: "error",
        message: error instanceof Error ? error.message : "Couldn't send your message right now. Please try again.",
      });
    } finally {
      setSending(false);
    }
  });

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    handleChange(event);
    if (result) setResult(null);
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      onChange={onFormChange}
      aria-labelledby={titleId}
      aria-busy={sending}
      className={formCardClass}
    >
      <h2 id={titleId} className="text-2xl font-bold">
        Send a message
      </h2>
      <p className="mt-1 text-sm text-muted">All fields are required.</p>

      <div key={fieldsKey}>
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <TextField
            label="Name"
            name="name"
            type="text"
            autoComplete="name"
            maxLength={MAX_NAME_LENGTH}
            error={errors.name}
          />
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            maxLength={MAX_EMAIL_LENGTH}
            error={errors.email}
          />
        </div>

        <SelectField label="Topic" name="topic" options={topics} defaultValue={topics[0]} className="mt-5" />
        <TextAreaField
          label="Message"
          name="message"
          rows={6}
          maxLength={MAX_MESSAGE_LENGTH}
          error={errors.message}
          className="mt-5"
        />
      </div>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <button type="submit" disabled={sending} className={`${buttonClass("primary")} disabled:opacity-70`}>
          {sending ? "Sending..." : "Send message"}
        </button>
        <FormStatus tone={result?.tone} message={result?.message ?? null} />
      </div>
    </form>
  );
}
