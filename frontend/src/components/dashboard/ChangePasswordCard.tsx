"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckboxField, FormStatus, TextField } from "@/components/forms/fields";
import { KeyIcon } from "@/components/ui/icons";
import { buttonClass, cardClass } from "@/components/ui/styles";
import { changePassword } from "@/lib/account";
import { isSessionExpired } from "@/lib/api";

// Same rules as sign-up and the backend (`check_new_password`).
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

type FieldErrors = { current?: string; next?: string };

function checkFields(current: string, next: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!current) errors.current = "Enter your current password.";
  if (next.length < MIN_PASSWORD_LENGTH) errors.next = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  else if (next.length > MAX_PASSWORD_LENGTH) errors.next = `Use ${MAX_PASSWORD_LENGTH} characters or fewer.`;
  else if (next === current) errors.next = "Choose a new password that differs from the current one.";
  return errors;
}

function resultMessage(revoked: number): string {
  const base = "Password changed. Your other devices have been signed out.";
  if (revoked === 0) return base;
  return `${base} ${revoked === 1 ? "1 API key was" : `${revoked} API keys were`} revoked.`;
}

/** Account setting: a new password, with the option to revoke every API key at the same time. */
export function ChangePasswordCard({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [revokeKeys, setRevokeKeys] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Next keeps a left page's state; don't keep typed passwords in it.
  useEffect(
    () => () => {
      setCurrent("");
      setNext("");
    },
    [],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setStatus(null);
    const fieldErrors = checkFields(current, next);
    setErrors(fieldErrors);
    if (fieldErrors.current || fieldErrors.next) return;

    setSaving(true);
    try {
      const revoked = await changePassword({ currentPassword: current, newPassword: next, revokeApiKeys: revokeKeys });
      setCurrent("");
      setNext("");
      setRevokeKeys(false);
      setStatus({ tone: "success", message: resultMessage(revoked) });
    } catch (error) {
      if (isSessionExpired(error)) {
        onSessionExpired();
        return;
      }
      setStatus({
        tone: "error",
        message: error instanceof Error ? error.message : "Couldn't change your password right now.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={`${cardClass} p-5 shadow-hard sm:p-6`}>
      <div className="mb-4 flex items-center gap-3">
        <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl border-2 border-line bg-lavender">
          <KeyIcon width={18} height={18} />
        </span>
        <h3 className="font-display text-xl font-bold">Change password</h3>
      </div>
      <p className="mb-5 text-sm leading-relaxed text-muted">
        You stay signed in here; other devices are signed out. API keys keep working unless you revoke them below.
      </p>
      <form onSubmit={handleSubmit} noValidate aria-busy={saving} className="space-y-4">
        <TextField
          label="Current password"
          name="current-password"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
          error={errors.current}
        />
        <TextField
          label="New password"
          name="new-password"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(event) => setNext(event.target.value)}
          error={errors.next}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        />
        <CheckboxField
          name="revoke-api-keys"
          checked={revokeKeys}
          onChange={(event) => setRevokeKeys(event.target.checked)}
          label="Also revoke all my API keys. Do this if you think a key or your password leaked."
        />
        <button type="submit" disabled={saving} className={`${buttonClass("secondary", "sm")} disabled:opacity-70`}>
          {saving ? "Changing..." : "Change password"}
        </button>
        <FormStatus message={status?.message ?? null} tone={status?.tone} />
      </form>
    </div>
  );
}
