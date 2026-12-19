"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { FormStatus, TextField, formCardClass } from "@/components/forms/fields";
import { readField, useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { useResetWhenHidden } from "@/components/forms/useResetWhenHidden";
import { buttonClass } from "@/components/ui/styles";
import { nextAuthStep } from "@/lib/authSteps";
import { isValidEmail } from "@/lib/email";
import { useAdminAuth } from "./AdminAuthProvider";

type Field = "email" | "password";

const fieldOrder: readonly Field[] = ["email", "password"];
const missingPasswordMessage = "Enter your password.";

function validate(formData: FormData): FieldErrors<Field> {
  const email = readField(formData, "email");
  const errors: FieldErrors<Field> = {};
  if (!email) errors.email = "Enter your email address.";
  else if (!isValidEmail(email)) errors.email = "Enter an email address like name@example.com.";
  // Passwords are not trimmed: spaces can be part of a password.
  if (!formData.get("password")) errors.password = missingPasswordMessage;
  return errors;
}

/** Admin log in. Uses the shared auth endpoint, then checks the account's role with `/admin/me`. */
export function LoginForm() {
  const router = useRouter();
  const { status, account, notice, clearNotice, signIn } = useAdminAuth();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const formRef = useResetWhenHidden();

  useEffect(() => {
    if (status === "signed_in" && account) {
      router.replace(nextAuthStep(account) ?? "/");
    }
  }, [status, account, router]);

  const { errors, handleSubmit, handleChange } = useValidatedForm(validate, fieldOrder, async (formData) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    clearNotice();
    try {
      await signIn(readField(formData, "email"), String(formData.get("password") ?? ""));
      // The effect above moves on once the account is stored.
    } catch (error) {
      setServerError(error instanceof Error ? error.message : "Couldn't log in right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  });

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    handleChange(event);
    if (serverError) setServerError(null);
    if (notice) clearNotice();
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      onChange={onFormChange}
      aria-label="Log in"
      aria-busy={submitting}
      className={formCardClass}
    >
      <div className="space-y-5">
        <TextField label="Email" name="email" type="email" autoComplete="email" spellCheck={false} error={errors.email} />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          error={errors.password}
        />
      </div>
      <button
        type="submit"
        disabled={submitting || status === "loading"}
        className={`${buttonClass("primary")} mt-6 w-full disabled:opacity-70`}
      >
        {submitting ? "Logging in..." : "Log in"}
      </button>
      <div className="mt-4">
        <FormStatus tone="error" message={serverError ?? notice} />
      </div>
    </form>
  );
}
