"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { FormStatus, TextField, formCardClass } from "@/components/forms/fields";
import { readField, useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { CopyableValue } from "@/components/ui/CopyableValue";
import { buttonClass, textLinkClass } from "@/components/ui/styles";
import { confirmTwoFactorSetup, startTwoFactorSetup, type TwoFactorSetup } from "@/lib/auth";
import { TWO_FACTOR_SETUP_PATH } from "@/lib/authSteps";
import { useAdminAuth } from "./AdminAuthProvider";
import { QrCode } from "./QrCode";
import { RecoveryCodesList } from "./RecoveryCodesList";
import { SessionPending } from "./SessionPending";
import { useAuthStepGuard } from "./useAuthStepGuard";

type Step =
  | { kind: "start" }
  | { kind: "scan"; setupCode: string; setup: TwoFactorSetup }
  | { kind: "codes"; codes: string[] };

const messages = {
  passwordMissing: "Enter your password.",
  setupCodeMissing: "Enter the setup code a super admin gave you.",
  codeInvalid: "Enter the 6-digit code from your authenticator app.",
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/**
 * Two-factor setup for an admin who has none yet: the password and a one-time setup code from a
 * super admin (so a stolen password alone can't enrol the attacker's phone), then a code from the
 * new authenticator, then the recovery codes, shown once.
 */
export function TwoFactorSetupForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: "start" });
  // Held while the recovery codes are on screen: the session is already raised by then.
  const { status, account, updateAccount, onThisStep } = useAuthStepGuard(TWO_FACTOR_SETUP_PATH, step.kind === "codes");
  // Next keeps a page's state when the visitor leaves it, to restore it on the way back. The key
  // and the recovery codes are one-time values: forget them as soon as the page is left, or a
  // later visit (after a 2FA reset, say) would show stale codes.
  useEffect(() => () => setStep({ kind: "start" }), []);

  if (step.kind === "codes" && account) {
    return (
      <div className={formCardClass}>
        <h2 className="text-lg font-semibold">Save your recovery codes</h2>
        <p className="mt-2 text-sm text-muted">
          Two-factor authentication is on. If you lose your phone, each of these codes opens the panel
          once instead of an app code. Store them somewhere safe: they won&apos;t be shown again.
        </p>
        <div className="mt-5">
          <RecoveryCodesList codes={step.codes} />
        </div>
        <button
          type="button"
          onClick={() => {
            updateAccount({ ...account, two_factor: "verified" });
            router.replace("/");
          }}
          className={`${buttonClass("primary")} mt-4 w-full`}
        >
          I&apos;ve saved them, open the panel
        </button>
      </div>
    );
  }

  if (!onThisStep || !account) return <SessionPending status={status} />;

  if (step.kind === "scan") {
    return (
      <ScanStep
        email={account.email}
        setup={step.setup}
        setupCode={step.setupCode}
        onRestart={() => setStep({ kind: "start" })}
        onDone={(codes) => setStep({ kind: "codes", codes })}
      />
    );
  }
  return (
    <StartStep email={account.email} onStarted={(setupCode, setup) => setStep({ kind: "scan", setupCode, setup })} />
  );
}

type StartField = "password" | "setupCode";
const startFieldOrder: readonly StartField[] = ["password", "setupCode"];

function readSecret(formData: FormData): string {
  return String(formData.get("password") ?? "");
}

function validateStart(formData: FormData): FieldErrors<StartField> {
  const errors: FieldErrors<StartField> = {};
  if (!readSecret(formData)) errors.password = messages.passwordMissing;
  if (!readField(formData, "setupCode")) errors.setupCode = messages.setupCodeMissing;
  return errors;
}

type StartStepProps = { email: string; onStarted: (setupCode: string, setup: TwoFactorSetup) => void };

function StartStep({ email, onStarted }: StartStepProps) {
  const { handleAuthError, signOut } = useAdminAuth();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { errors, handleSubmit, handleChange } = useValidatedForm(validateStart, startFieldOrder, async (formData) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    const setupCode = readField(formData, "setupCode");
    try {
      onStarted(setupCode, await startTwoFactorSetup({ password: readSecret(formData), setupCode }));
    } catch (error) {
      if (!handleAuthError(error)) setServerError(errorMessage(error, "Couldn't start the setup."));
    } finally {
      setSubmitting(false);
    }
  });

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    handleChange(event);
    if (serverError) setServerError(null);
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      onChange={onFormChange}
      aria-label="Start two-factor setup"
      aria-busy={submitting}
      className={formCardClass}
    >
      <p className="text-sm text-muted">
        Signed in as <span className="font-semibold text-foreground">{email}</span>
      </p>
      <div className="mt-5 space-y-5">
        <TextField label="Password" name="password" type="password" autoComplete="current-password" error={errors.password} />
        <TextField
          label="Setup code"
          name="setupCode"
          autoComplete="off"
          spellCheck={false}
          hint="The one-time code a super admin gave you. It works for 72 hours."
          error={errors.setupCode}
        />
      </div>
      <button type="submit" disabled={submitting} className={`${buttonClass("primary")} mt-6 w-full disabled:opacity-70`}>
        {submitting ? "Checking..." : "Continue"}
      </button>
      <div className="mt-4">
        <FormStatus tone="error" message={serverError} />
      </div>
      <p className="mt-4 text-sm">
        <button type="button" onClick={() => void signOut()} className={textLinkClass}>
          Log out instead
        </button>
      </p>
    </form>
  );
}

type ScanField = "code";
const scanFieldOrder: readonly ScanField[] = ["code"];

function compactCode(formData: FormData): string {
  return readField(formData, "code").replace(/\s/g, "");
}

function validateScan(formData: FormData): FieldErrors<ScanField> {
  return /^[0-9]{6}$/.test(compactCode(formData)) ? {} : { code: messages.codeInvalid };
}

/** Groups the text key in fours, as authenticator apps show it, so it's easier to type. */
function groupKey(key: string): string {
  return key.match(/.{1,4}/g)?.join(" ") ?? key;
}

type ScanStepProps = {
  email: string;
  setup: TwoFactorSetup;
  setupCode: string;
  onRestart: () => void;
  onDone: (codes: string[]) => void;
};

function ScanStep({ email, setup, setupCode, onRestart, onDone }: ScanStepProps) {
  const { handleAuthError } = useAdminAuth();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { errors, handleSubmit, handleChange } = useValidatedForm(validateScan, scanFieldOrder, async (formData) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    try {
      onDone(await confirmTwoFactorSetup({ setupCode, code: compactCode(formData) }));
    } catch (error) {
      if (!handleAuthError(error)) setServerError(errorMessage(error, "Couldn't finish the setup."));
    } finally {
      setSubmitting(false);
    }
  });

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    handleChange(event);
    if (serverError) setServerError(null);
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      onChange={onFormChange}
      aria-label="Confirm two-factor setup"
      aria-busy={submitting}
      className={formCardClass}
    >
      <p className="text-sm text-muted">
        Scan this code with an authenticator app (Google Authenticator, 1Password, Aegis or similar), then
        enter the 6-digit code it shows.
      </p>
      <div className="mt-5 flex justify-center">
        <QrCode value={setup.otpauth_uri} label={`Authenticator QR code for ${email}`} />
      </div>
      <p className="mt-5 text-sm text-muted">Can&apos;t scan it? Type this key into the app instead:</p>
      <div className="mt-2">
        <CopyableValue value={groupKey(setup.secret)} label="authenticator key" />
      </div>
      <TextField
        className="mt-3"
        label="Code from the app"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        error={errors.code}
      />
      <button type="submit" disabled={submitting} className={`${buttonClass("primary")} mt-6 w-full disabled:opacity-70`}>
        {submitting ? "Checking..." : "Turn on two-factor"}
      </button>
      <div className="mt-4">
        <FormStatus tone="error" message={serverError} />
      </div>
      <p className="mt-4 text-sm">
        <button type="button" onClick={onRestart} className={textLinkClass}>
          Start again
        </button>
      </p>
    </form>
  );
}
