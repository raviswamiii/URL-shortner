"use client";

import { useState, type FormEvent } from "react";
import { TextField } from "@/components/forms/fields";
import { CheckIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { isSessionExpired } from "@/lib/api";
import { checkRedirectUrl, MAX_REDIRECT_URL_LENGTH } from "@/lib/domainRedirects";
import { updateDomainRedirects, type BrandedDomain } from "@/lib/domains";

type DomainRedirectsFormProps = {
  domain: BrandedDomain;
  onChange: (domain: BrandedDomain) => void;
  onSessionExpired: () => void;
};

type Values = { root: string; notFound: string };
type Errors = { root?: string; notFound?: string };

function savedValues(domain: BrandedDomain): Values {
  return { root: domain.root_redirect_url ?? "", notFound: domain.not_found_redirect_url ?? "" };
}

/**
 * The domain's two optional redirects: where its root address goes, and where codes that don't
 * exist on it go. Empty fields keep the "not found" page. Checked here as the backend would.
 */
export function DomainRedirectsForm({ domain, onChange, onSessionExpired }: DomainRedirectsFormProps) {
  const [values, setValues] = useState<Values>(() => savedValues(domain));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const stored = savedValues(domain);
  const changed = values.root.trim() !== stored.root || values.notFound.trim() !== stored.notFound;
  const verified = domain.status === "verified";
  const headingId = `domain-${domain.id}-redirects`;

  function update(field: keyof Values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError(null);
    setSaved(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !changed) return;
    const root = checkRedirectUrl(values.root, domain.hostname);
    const notFound = checkRedirectUrl(values.notFound, domain.hostname);
    if (!root.ok || !notFound.ok) {
      setErrors({ root: root.ok ? undefined : root.error, notFound: notFound.ok ? undefined : notFound.error });
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const updated = await updateDomainRedirects(domain.id, {
        root_redirect_url: root.url,
        not_found_redirect_url: notFound.url,
      });
      setValues(savedValues(updated));
      setSaved(true);
      onChange(updated);
    } catch (error) {
      if (isSessionExpired(error)) {
        onSessionExpired();
        return;
      }
      setFormError(error instanceof Error ? error.message : "Couldn't save the redirects right now.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby={headingId} className="mt-6 border-t-2 border-line-soft pt-5">
      <h4 id={headingId} className="font-semibold">
        Redirects <span className="text-sm font-normal text-muted">(optional)</span>
      </h4>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Send visitors somewhere useful instead of a &quot;not found&quot; page.
        {verified ? null : " They start working once the domain is verified."}
      </p>

      <form onSubmit={handleSubmit} noValidate aria-busy={saving} className="mt-4 space-y-4">
        <TextField
          label="Domain root"
          name={`domain-${domain.id}-root-redirect`}
          type="url"
          inputMode="url"
          value={values.root}
          onChange={(event) => update("root", event.target.value)}
          placeholder="https://yourbrand.com/"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={MAX_REDIRECT_URL_LENGTH + 100}
          className="[&_input]:font-mono"
          error={errors.root}
          hint={`Where ${domain.hostname}/ takes visitors, such as your website. Leave empty for "not found".`}
        />
        <TextField
          label="Unknown short links"
          name={`domain-${domain.id}-not-found-redirect`}
          type="url"
          inputMode="url"
          value={values.notFound}
          onChange={(event) => update("notFound", event.target.value)}
          placeholder="https://yourbrand.com/"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={MAX_REDIRECT_URL_LENGTH + 100}
          className="[&_input]:font-mono"
          error={errors.notFound}
          hint={`Where a mistyped ${domain.hostname} link takes visitors. Deleted and expired links still say so. Leave empty for "not found".`}
        />

        <div role="status" aria-live="polite" className="text-sm empty:hidden">
          {formError ? (
            <p className="rounded-xl border-2 border-line bg-pink/30 p-3 dark:bg-pink/15">{formError}</p>
          ) : saved ? (
            <p className="flex items-center gap-2 font-medium">
              <CheckIcon width={16} height={16} aria-hidden="true" />
              Redirects saved.
            </p>
          ) : null}
        </div>

        {/* aria-disabled, not disabled: after a save the button keeps focus instead of dropping it. */}
        <button
          type="submit"
          aria-disabled={saving || !changed}
          className={`${buttonClass("secondary", "sm")} aria-disabled:cursor-not-allowed aria-disabled:opacity-60`}
        >
          {saving ? "Saving..." : "Save redirects"}
        </button>
      </form>
    </section>
  );
}
