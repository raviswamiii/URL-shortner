"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CheckboxField, FormStatus, TextField, formCardClass } from "@/components/forms/fields";
import { useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { useResetWhenHidden } from "@/components/forms/useResetWhenHidden";
import { buttonClass, textLinkClass } from "@/components/ui/styles";
import { changePassword } from "@/lib/auth";
import { nextAuthStep } from "@/lib/authSteps";
import { useAdminAuth } from "./AdminAuthProvider";

type Field = "currentPassword" | "newPassword" | "confirmPassword";

const fieldOrder: readonly Field[] = ["currentPassword", "newPassword", "confirmPassword"];
// Keep in step with MIN_PASSWORD_LENGTH and MAX_PASSWORD_LENGTH in backend/app/schemas.py.
const MIN_LENGTH = 8;
const MAX_LENGTH = 128;

const messages = {
  currentMissing: "Enter your current password.",
  tooShort: `Use at least ${MIN_LENGTH} characters.`,
  tooLong: `Use at most ${MAX_LENGTH} characters.`,
  unchanged: "Choose a password different from the current one.",
  mismatch: "The two new passwords don't match.",
};

function readSecret(formData: FormData, name: Field): string {
  return String(formData.get(name) ?? "");
}

function validate(formData: FormData): FieldErrors<Field> {
  const current = readSecret(formData, "currentPassword");
  const next = readSecret(formData, "newPassword");
  const errors: FieldErrors<Field> = {};
  if (!current) errors.currentPassword = messages.currentMissing;
  if (next.length < MIN_LENGTH) errors.newPassword = messages.tooShort;
  else if (next.length > MAX_LENGTH) errors.newPassword = messages.tooLong;
  else if (next === current) errors.newPassword = messages.unchanged;
  if (readSecret(formData, "confirmPassword") !== next) errors.confirmPassword = messages.mismatch;
  return errors;
}

/**
 * Password change for the signed-in admin. A new admin lands here first: their temporary password
 * opens no other page until it is replaced.
 */
export function ChangePasswordForm() {
  const router = useRouter();
  const { status, account, handleAuthError, updateAccount, signOut } = useAdminAuth();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const formRef = useResetWhenHidden();

  useEffect(() => {
    if (status === "signed_out") router.replace("/login");
  }, [status, router]);

  const { errors, handleSubmit, handleChange } = useValidatedForm(validate, fieldOrder, async (formData) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    try {
      const updated = await changePassword({
        currentPassword: readSecret(formData, "currentPassword"),
        newPassword: readSecret(formData, "newPassword"),
        revokeApiKeys: formData.get("revokeApiKeys") === "on",
      });
      updateAccount(updated);
      router.replace(nextAuthStep(updated) ?? "/");
    } catch (error) {
      if (!handleAuthError(error)) {
        setServerError(error instanceof Error ? error.message : "Couldn't change your password.");
      }
    } finally {
      setSubmitting(false);
    }
  });

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    handleChange(event);
    if (serverError) setServerError(null);
  }

  if (status !== "signed_in" || !account) {
    return (
      <div className={formCardClass}>
        <p role="status" className="text-sm text-muted">
          {status === "unavailable" ? "Couldn't reach the backend. Reload the page to try again." : "Checking your session..."}
        </p>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      onChange={onFormChange}
      aria-label="Change password"
      aria-busy={submitting}
      className={formCardClass}
    >
      <p className="text-sm text-muted">
        Signed in as <span className="font-semibold text-foreground">{account.email}</span>
      </p>
      <div className="mt-5 space-y-5">
        <TextField
          label={account.must_change_password ? "Temporary password" : "Current password"}
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          error={errors.currentPassword}
        />
        <TextField
          label="New password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          hint={`${MIN_LENGTH} to ${MAX_LENGTH} characters.`}
          error={errors.newPassword}
        />
        <TextField
          label="Repeat new password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword}
        />
        {account.must_change_password ? null : (
          <CheckboxField
            name="revokeApiKeys"
            label="Also revoke all my API keys. They keep working after a password change otherwise."
          />
        )}
      </div>
      <button type="submit" disabled={submitting} className={`${buttonClass("primary")} mt-6 w-full disabled:opacity-70`}>
        {submitting ? "Saving..." : "Save new password"}
      </button>
      <div className="mt-4">
        <FormStatus tone="error" message={serverError} />
      </div>
      <p className="mt-4 text-sm">
        {account.must_change_password ? (
          <button type="button" onClick={() => void signOut()} className={textLinkClass}>
            Log out instead
          </button>
        ) : (
          <Link href="/" className={textLinkClass}>
            Back to the panel
          </Link>
        )}
      </p>
    </form>
  );
}
