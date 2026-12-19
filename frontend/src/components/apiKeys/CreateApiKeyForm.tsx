"use client";

import { useEffect, useState, type FormEvent } from "react";
import { FormStatus, SelectField, TextField } from "@/components/forms/fields";
import { PlusIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { isSessionExpired } from "@/lib/api";
import { checkApiKeyName, MAX_API_KEY_NAME_LENGTH } from "@/lib/apiKeyName";
import { createApiKey, type ApiKeyAccess, type CreatedApiKey } from "@/lib/apiKeys";

const ACCESS_OPTIONS: { value: ApiKeyAccess; label: string }[] = [
  { value: "read", label: "Read only: list links, analytics, tags and domains" },
  { value: "full", label: "Full access: also create, change and delete links" },
];

type CreateApiKeyFormProps = {
  /** At the account's key limit. */
  disabled: boolean;
  disabledReason: string | null;
  onCreated: (created: CreatedApiKey) => void;
  onSessionExpired: () => void;
};

type FieldErrors = { name?: string; password?: string };

/** Name, access and the account password; creates a key and hands it over to be shown once. */
export function CreateApiKeyForm({ disabled, disabledReason, onCreated, onSessionExpired }: CreateApiKeyFormProps) {
  const [name, setName] = useState("");
  const [access, setAccess] = useState<ApiKeyAccess>("read");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Next keeps a left page's state; don't keep a typed password in it.
  useEffect(() => () => setPassword(""), []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || disabled) return;
    setStatus(null);

    const nameCheck = checkApiKeyName(name);
    const nextErrors: FieldErrors = {
      name: nameCheck.ok ? undefined : nameCheck.error,
      password: password ? undefined : "Enter your password.",
    };
    setErrors(nextErrors);
    if (!nameCheck.ok || nextErrors.password) return;

    setSaving(true);
    try {
      const created = await createApiKey({ name: nameCheck.name, access, password });
      setName("");
      setAccess("read");
      setPassword("");
      onCreated(created);
    } catch (error) {
      if (isSessionExpired(error)) {
        onSessionExpired();
        return;
      }
      setPassword("");
      setStatus(error instanceof Error ? error.message : "Couldn't create the key right now.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={saving} className="space-y-4">
      <TextField
        label="Key name"
        name="api-key-name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Zapier, CI deploys, reporting script"
        autoComplete="off"
        maxLength={MAX_API_KEY_NAME_LENGTH * 2}
        disabled={disabled}
        error={errors.name}
        hint={disabledReason ?? "Name it after the app or script that will use it."}
      />
      <SelectField
        label="Access"
        name="api-key-access"
        value={access}
        onChange={(next) => setAccess(next as ApiKeyAccess)}
        options={ACCESS_OPTIONS}
      />
      <TextField
        label="Your password"
        name="api-key-password"
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        autoComplete="current-password"
        disabled={disabled}
        error={errors.password}
        hint="Confirms it's you before a new key is made."
      />
      <button
        type="submit"
        disabled={saving || disabled}
        className={`${buttonClass("primary", "sm")} disabled:opacity-70`}
      >
        <PlusIcon width={16} height={16} />
        {saving ? "Creating..." : "Create key"}
      </button>
      <FormStatus message={status} tone="error" />
    </form>
  );
}
