"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { FormStatus, TextField, formCardClass } from "@/components/forms/fields";
import { readField, useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { useResetWhenHidden } from "@/components/forms/useResetWhenHidden";
import { buttonClass } from "@/components/ui/styles";
import { dashboardHref } from "@/config/navigation";
import { loginAccount } from "@/lib/auth";
import { isValidEmail } from "@/lib/email";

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

/** Log in form backed by FastAPI HttpOnly cookie authentication. */
export function LoginForm() {
  const router = useRouter();
  const { user, isLoading, sessionNotice, clearSessionNotice, setUser } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const formRef = useResetWhenHidden();

  useEffect(() => {
    if (!isLoading && user) {
      router.replace(dashboardHref);
    }
  }, [isLoading, user, router]);

  const { errors, handleSubmit, handleChange } = useValidatedForm(
    validate,
    fieldOrder,
    async (formData) => {
      if (submitting) return;
      setSubmitting(true);
      setServerError(null);
      clearSessionNotice();

      try {
        const loggedInUser = await loginAccount({
          email: readField(formData, "email"),
          password: String(formData.get("password") ?? ""),
        });
        setUser(loggedInUser);
        router.push(dashboardHref);
      } catch (error) {
        setServerError(
          error instanceof Error ? error.message : "Couldn't log in right now. Please try again.",
        );
      } finally {
        setSubmitting(false);
      }
    },
  );

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    handleChange(event);
    if (serverError) setServerError(null);
    if (sessionNotice) clearSessionNotice();
  }

  const statusMessage = serverError ?? sessionNotice;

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
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          error={errors.email}
        />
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
        disabled={submitting}
        className={`${buttonClass("primary")} mt-6 w-full disabled:opacity-70`}
      >
        {submitting ? "Logging in..." : "Log in"}
      </button>
      <div className="mt-4">
        <FormStatus tone="error" message={statusMessage} />
      </div>
    </form>
  );
}
