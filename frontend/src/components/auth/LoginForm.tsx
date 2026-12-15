"use client";

import { FormStatus, TextField, formCardClass } from "@/components/forms/fields";
import { readField, useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { buttonClass } from "@/components/ui/styles";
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

/**
 * Log in form. Accounts arrive with the backend (Phase 3), so a valid form only
 * explains that signing in isn't available yet. Nothing is sent.
 */
export function LoginForm() {
  const { errors, isValidSubmit, handleSubmit, handleChange } = useValidatedForm(validate, fieldOrder);

  return (
    <form noValidate onSubmit={handleSubmit} onChange={handleChange} aria-label="Log in" className={formCardClass}>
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

      <button type="submit" className={`${buttonClass("primary")} mt-6 w-full`}>
        Log in
      </button>
      <div className="mt-4">
        <FormStatus message={isValidSubmit ? "Signing in isn't available yet. Nothing was sent." : null} />
      </div>
    </form>
  );
}
