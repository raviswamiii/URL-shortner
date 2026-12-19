"use client";

import { useState, type FormEvent } from "react";
import { useAdminAccount, useAdminAuth } from "@/components/auth/AdminAuthProvider";
import { FormStatus, TextField } from "@/components/forms/fields";
import { readField, useValidatedForm, type FieldErrors } from "@/components/forms/useValidatedForm";
import { Dialog } from "@/components/ui/Dialog";
import { buttonClass } from "@/components/ui/styles";
import { createAdmin, type CreatedAdmin } from "@/lib/admin";
import { isValidEmail } from "@/lib/email";

type Field = "name" | "email";

const fieldOrder: readonly Field[] = ["name", "email"];
// Keep in step with check_person_name in backend/app/schemas.py.
const MAX_NAME_LENGTH = 120;

function validate(formData: FormData): FieldErrors<Field> {
  const name = readField(formData, "name");
  const email = readField(formData, "email");
  const errors: FieldErrors<Field> = {};
  if (!name) errors.name = "Enter the admin's name.";
  else if (name.length > MAX_NAME_LENGTH) errors.name = `Use at most ${MAX_NAME_LENGTH} characters.`;
  if (!email) errors.email = "Enter the admin's email address.";
  else if (!isValidEmail(email)) errors.email = "Enter an email address like name@example.com.";
  return errors;
}

type CreateAdminDialogProps = {
  open: boolean;
  onClose: () => void;
  onCreated: (created: CreatedAdmin) => void;
};

/** Creates an admin account. The backend generates its temporary password and returns it once. */
export function CreateAdminDialog({ open, onClose, onCreated }: CreateAdminDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Create an admin account">
      {open ? <CreateAdminForm onClose={onClose} onCreated={onCreated} /> : null}
    </Dialog>
  );
}

function CreateAdminForm({ onClose, onCreated }: Omit<CreateAdminDialogProps, "open">) {
  const { handleAuthError } = useAdminAuth();
  const twoFactorEnabled = useAdminAccount().two_factor_enabled;
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { errors, handleSubmit, handleChange } = useValidatedForm(validate, fieldOrder, async (formData) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    try {
      const created = await createAdmin({ name: readField(formData, "name"), email: readField(formData, "email") });
      onCreated(created);
    } catch (error) {
      if (handleAuthError(error)) onClose();
      else setServerError(error instanceof Error ? error.message : "Couldn't create the admin account.");
    } finally {
      setSubmitting(false);
    }
  });

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    handleChange(event);
    if (serverError) setServerError(null);
  }

  return (
    <form noValidate onSubmit={handleSubmit} onChange={onFormChange} aria-busy={submitting}>
      <p className="text-sm leading-relaxed text-muted">
        {twoFactorEnabled
          ? "The account gets a temporary password and a two-factor setup code, both shown once on the next screen. The new admin replaces the password the first time they sign in, then sets up an authenticator app with the code."
          : "The account gets a temporary password, shown once on the next screen. The new admin replaces it the first time they sign in."}{" "}
        To give an existing account admin access, promote it instead.
      </p>
      <div className="mt-5 space-y-5">
        <TextField label="Name" name="name" autoComplete="off" maxLength={MAX_NAME_LENGTH} error={errors.name} />
        <TextField label="Email" name="email" type="email" autoComplete="off" spellCheck={false} error={errors.email} />
      </div>
      <div className="mt-4">
        <FormStatus tone="error" message={serverError} />
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onClose} className={buttonClass("secondary", "sm")}>
          Cancel
        </button>
        <button type="submit" disabled={submitting} className={`${buttonClass("primary", "sm")} disabled:opacity-60`}>
          {submitting ? "Creating..." : "Create admin"}
        </button>
      </div>
    </form>
  );
}
