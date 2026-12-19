"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { FormStatus, TextField, formCardClass } from "@/components/forms/fields";
import { useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { useResetWhenHidden } from "@/components/forms/useResetWhenHidden";
import { buttonClass, textLinkClass } from "@/components/ui/styles";
import { regenerateRecoveryCodes } from "@/lib/auth";
import { RecoveryCodesList } from "./RecoveryCodesList";
import { SessionPending } from "./SessionPending";
import { useAuthStepGuard } from "./useAuthStepGuard";

type Field = "password";
const fieldOrder: readonly Field[] = ["password"];
const messages = { passwordMissing: "Enter your password." };

function readSecret(formData: FormData): string {
  return String(formData.get("password") ?? "");
}

function validate(formData: FormData): FieldErrors<Field> {
  return readSecret(formData) ? {} : { password: messages.passwordMissing };
}

/**
 * New recovery codes for a signed-in admin, for when the old ones are used up or may have leaked.
 * Every earlier code stops working. The password is asked again, so an unattended session alone
 * can't take the codes.
 */
export function RecoveryCodesForm() {
  const [codes, setCodes] = useState<string[] | null>(null);
  const { status, account, onThisStep, handleAuthError } = useAuthStepGuard(null, codes !== null);
  // Next keeps a page's state when the visitor leaves it; forget the codes as soon as it's left.
  useEffect(() => () => setCodes(null), []);
  const [submitting, setSubmitting] = useState(false);
  const formRef = useResetWhenHidden();
  const [serverError, setServerError] = useState<string | null>(null);

  const { errors, handleSubmit, handleChange } = useValidatedForm(validate, fieldOrder, async (formData) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    try {
      setCodes(await regenerateRecoveryCodes(readSecret(formData)));
    } catch (error) {
      if (!handleAuthError(error)) {
        setServerError(error instanceof Error ? error.message : "Couldn't create new recovery codes.");
      }
    } finally {
      setSubmitting(false);
    }
  });

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    handleChange(event);
    if (serverError) setServerError(null);
  }

  if (codes) {
    return (
      <div className={formCardClass}>
        <p className="text-sm text-muted">
          Your earlier recovery codes no longer work. Store these somewhere safe: they won&apos;t be shown
          again.
        </p>
        <div className="mt-5">
          <RecoveryCodesList codes={codes} />
        </div>
        <Link href="/" className={`${buttonClass("primary")} mt-4 w-full`}>
          Back to the panel
        </Link>
      </div>
    );
  }

  if (!onThisStep || !account) return <SessionPending status={status} />;

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      onChange={onFormChange}
      aria-label="New recovery codes"
      aria-busy={submitting}
      className={formCardClass}
    >
      <p className="text-sm text-muted">
        Signed in as <span className="font-semibold text-foreground">{account.email}</span>. New codes replace
        all of your current ones.
      </p>
      <TextField
        className="mt-5"
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        error={errors.password}
      />
      <button type="submit" disabled={submitting} className={`${buttonClass("primary")} mt-6 w-full disabled:opacity-70`}>
        {submitting ? "Creating..." : "Create new recovery codes"}
      </button>
      <div className="mt-4">
        <FormStatus tone="error" message={serverError} />
      </div>
      <p className="mt-4 text-sm">
        <Link href="/" className={textLinkClass}>
          Back to the panel
        </Link>
      </p>
    </form>
  );
}
