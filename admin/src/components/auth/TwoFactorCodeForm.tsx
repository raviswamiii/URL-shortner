"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FormStatus, TextField, formCardClass } from "@/components/forms/fields";
import { readField, useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { buttonClass, textLinkClass } from "@/components/ui/styles";
import { verifyTwoFactor } from "@/lib/auth";
import { TWO_FACTOR_CODE_PATH, looksLikeTwoFactorCode } from "@/lib/authSteps";
import { SessionPending } from "./SessionPending";
import { useAuthStepGuard } from "./useAuthStepGuard";

type Field = "code";
const fieldOrder: readonly Field[] = ["code"];

function validate(formData: FormData): FieldErrors<Field> {
  return looksLikeTwoFactorCode(readField(formData, "code"))
    ? {}
    : { code: "Enter the 6-digit code from your authenticator app, or a recovery code." };
}

/**
 * The second sign-in step for an admin with 2FA on: a code from the authenticator app, or one of
 * the recovery codes when the phone is lost (each works once).
 */
export function TwoFactorCodeForm() {
  const router = useRouter();
  const { status, account, onThisStep, handleAuthError, updateAccount, signOut } =
    useAuthStepGuard(TWO_FACTOR_CODE_PATH);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { errors, handleSubmit, handleChange } = useValidatedForm(validate, fieldOrder, async (formData) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    try {
      updateAccount(await verifyTwoFactor(readField(formData, "code")));
      router.replace("/");
    } catch (error) {
      if (!handleAuthError(error)) {
        setServerError(error instanceof Error ? error.message : "Couldn't check the code.");
      }
    } finally {
      setSubmitting(false);
    }
  });

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    handleChange(event);
    if (serverError) setServerError(null);
  }

  if (!onThisStep || !account) return <SessionPending status={status} />;

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      onChange={onFormChange}
      aria-label="Two-factor code"
      aria-busy={submitting}
      className={formCardClass}
    >
      <p className="text-sm text-muted">
        Signed in as <span className="font-semibold text-foreground">{account.email}</span>
      </p>
      <TextField
        className="mt-5"
        label="Authentication code"
        name="code"
        autoComplete="one-time-code"
        spellCheck={false}
        maxLength={32}
        hint="From your authenticator app. Lost your phone? Enter a recovery code instead."
        error={errors.code}
      />
      <button type="submit" disabled={submitting} className={`${buttonClass("primary")} mt-6 w-full disabled:opacity-70`}>
        {submitting ? "Checking..." : "Verify"}
      </button>
      <div className="mt-4">
        <FormStatus tone="error" message={serverError} />
      </div>
      <p className="mt-4 text-sm text-muted">
        No phone and no recovery codes? Ask a super admin for a new setup code.{" "}
        <button type="button" onClick={() => void signOut()} className={textLinkClass}>
          Log out
        </button>
      </p>
    </form>
  );
}
