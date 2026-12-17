"use client";

import { useState, type FormEvent } from "react";
import { TextField } from "@/components/forms/fields";
import { PlusIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { siteConfig } from "@/config/site";
import { isSessionExpired } from "@/lib/api";
import { checkDomainInput, hostsOf } from "@/lib/domainName";
import { addDomain, type BrandedDomain } from "@/lib/domains";

// The site's own hosts can't be connected; the backend also refuses its short link host.
const OWN_HOSTS = hostsOf([siteConfig.url, siteConfig.apiUrl]);

type AddDomainFormProps = {
  /** At the account's domain limit. */
  disabled: boolean;
  disabledReason: string | null;
  onAdded: (domain: BrandedDomain) => void;
  onSessionExpired: () => void;
};

/** One field for a new domain. Checks it as the backend would, then adds it as pending. */
export function AddDomainForm({ disabled, disabledReason, onAdded, onSessionExpired }: AddDomainFormProps) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || disabled) return;
    const check = checkDomainInput(value, { ownHosts: OWN_HOSTS, siteName: siteConfig.name });
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setError(undefined);
    setSaving(true);
    try {
      const domain = await addDomain(check.hostname);
      setValue("");
      onAdded(domain);
    } catch (addError) {
      if (isSessionExpired(addError)) {
        onSessionExpired();
        return;
      }
      setError(addError instanceof Error ? addError.message : "Couldn't add that domain right now.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={saving} className="space-y-3">
      <TextField
        label="Domain"
        name="domain"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="go.yourbrand.com"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        inputMode="url"
        maxLength={300}
        disabled={disabled}
        className="[&_input]:font-mono"
        error={error}
        hint={disabledReason ?? "A domain or subdomain you own. A subdomain such as go.yourbrand.com is easiest."}
      />
      <button
        type="submit"
        disabled={saving || disabled}
        className={`${buttonClass("primary", "sm")} disabled:opacity-70`}
      >
        <PlusIcon width={16} height={16} />
        {saving ? "Adding..." : "Add domain"}
      </button>
    </form>
  );
}
