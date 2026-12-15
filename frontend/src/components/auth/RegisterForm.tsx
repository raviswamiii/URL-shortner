"use client";

import Link from "next/link";
import { CheckboxField, FormStatus, TextField, formCardClass } from "@/components/forms/fields";
import { readField, useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { buttonClass } from "@/components/ui/styles";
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

/**
 * Sign up form. Accounts arrive with the backend (Phase 3), so a valid form only
 * explains that creating accounts isn't available yet. Nothing is saved.
 */
export function RegisterForm() {
  const { errors, isValidSubmit, handleSubmit, handleChange } = useValidatedForm(validate, fieldOrder);

  return (
    <form noValidate onSubmit={handleSubmit} onChange={handleChange} aria-label="Sign up" className={formCardClass}>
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

      <button type="submit" className={`${buttonClass("primary")} mt-6 w-full`}>
        Create account
      </button>
      <div className="mt-4">
        <FormStatus message={isValidSubmit ? "Creating accounts isn't available yet. Nothing was saved." : null} />
      </div>
    </form>
  );
}
