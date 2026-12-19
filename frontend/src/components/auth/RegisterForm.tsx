"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { CheckboxField, FormStatus, TextField, formCardClass } from "@/components/forms/fields";
import { readField, useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { useResetWhenHidden } from "@/components/forms/useResetWhenHidden";
import { buttonClass } from "@/components/ui/styles";
import { dashboardHref } from "@/config/navigation";
import { registerAccount } from "@/lib/auth";
import { isValidEmail } from "@/lib/email";

type Field = "name" | "email" | "password" | "terms";

const fieldOrder: readonly Field[] = ["name", "email", "password", "terms"];
const MIN_PASSWORD_LENGTH = 8;

function validate(formData: FormData): FieldErrors<Field> {
  const name = readField(formData, "name");
  const email = readField(formData, "email");
  // Passwords are not trimmed: spaces can be part of a password.
  const password = formData.get("password");
  const errors: FieldErrors<Field> = {};

  if (!name) errors.name = "Enter your name.";
  if (!email) errors.email = "Enter your email address.";
  else if (!isValidEmail(email)) errors.email = "Enter an email address like name@example.com.";
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (!formData.get("terms")) errors.terms = "Agree to the terms to create an account.";
  return errors;
}

/** Sign up form backed by FastAPI account registration and HttpOnly cookie sessions. */
export function RegisterForm() {
  const router = useRouter();
  const { user, isLoading, setUser } = useAuth();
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

      try {
        const createdUser = await registerAccount({
          name: readField(formData, "name"),
          email: readField(formData, "email"),
          password: String(formData.get("password") ?? ""),
          termsAccepted: Boolean(formData.get("terms")),
        });
        setUser(createdUser);
        router.push(dashboardHref);
      } catch (error) {
        setServerError(
          error instanceof Error
            ? error.message
            : "Couldn't create your account right now. Please try again.",
        );
      } finally {
        setSubmitting(false);
      }
    },
  );

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    handleChange(event);
    if (serverError) setServerError(null);
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      onChange={onFormChange}
      aria-label="Sign up"
      aria-busy={submitting}
      className={formCardClass}
    >
      <div className="space-y-5">
        <TextField label="Name" name="name" type="text" autoComplete="name" error={errors.name} />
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
          autoComplete="new-password"
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          error={errors.password}
        />
        <CheckboxField
          name="terms"
          error={errors.terms}
          label={
            <>
              I agree to the{" "}
              <Link href="/terms" className="font-semibold underline underline-offset-4">
                Terms and conditions
              </Link>{" "}
              and the{" "}
              <Link href="/acceptable-use" className="font-semibold underline underline-offset-4">
                Acceptable use policy
              </Link>
              .
            </>
          }
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className={`${buttonClass("primary")} mt-6 w-full disabled:opacity-70`}
      >
        {submitting ? "Creating account..." : "Create account"}
      </button>
      <div className="mt-4">
        <FormStatus tone="error" message={serverError} />
      </div>
    </form>
  );
}
