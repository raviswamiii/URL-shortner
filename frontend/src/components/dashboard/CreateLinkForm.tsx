"use client";

import { useState, type FormEvent } from "react";
import { useVerifiedDomains } from "@/components/domains/useVerifiedDomains";
import { FormStatus, SelectField } from "@/components/forms/fields";
import { ArrowRightIcon, ChevronDownIcon, SlidersIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { ApiError, isSessionExpired } from "@/lib/api";
import {
  customDateError,
  describeDefaultExpiry,
  expiryPayload,
  PRESET_EXPIRY_DAYS,
  type ExpiryMode,
} from "@/lib/expiry";
import { createShortLink, type ShortenedLink } from "@/lib/links";
import { isShortenableUrl } from "@/lib/url";
import { AliasField } from "./AliasField";
import { ExpiryField } from "./ExpiryField";
import { TagInput } from "./TagInput";

type FieldErrors = Partial<Record<"url" | "alias" | "expiry", string>>;

const OPTIONS_PANEL_ID = "new-link-options";
const URL_ERROR_ID = "new-link-url-error";

type CreateLinkFormProps = {
  /** Id of the URL input, so other parts of the page (the empty list) can focus it. */
  urlInputId: string;
  /** The account's default expiration in days (null = never), shown on the "keep" choice. */
  defaultExpiryDays: number | null;
  tagSuggestions: string[];
  onCreated: (link: ShortenedLink) => void;
  onSessionExpired: () => void;
};

/** One-line reading of the expiration choice, e.g. "Expires in 90 days" or "Never expires". */
function describeExpiryChoice(mode: ExpiryMode, customDate: string, defaultExpiryDays: number | null): string {
  if (mode === "never") return "Never expires";
  if (mode === "preset") return `Expires in ${PRESET_EXPIRY_DAYS} days`;
  if (mode === "custom") {
    if (!customDate) return "Custom end date";
    // A date input value is a local calendar date; parse it as local midnight, not UTC.
    const date = new Date(`${customDate}T00:00`);
    return `Expires ${date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
  }
  return defaultExpiryDays === null ? "Never expires" : `Expires ${describeDefaultExpiry(defaultExpiryDays)}`;
}

/**
 * Dashboard command bar for a new link: paste a URL and shorten it in one step. A domain (when the
 * user has verified ones), an alias, tags and an expiration sit behind "Customize", with a
 * one-line summary of the current choices.
 */
export function CreateLinkForm({
  urlInputId,
  defaultExpiryDays,
  tagSuggestions,
  onCreated,
  onSessionExpired,
}: CreateLinkFormProps) {
  const [url, setUrl] = useState("");
  const [alias, setAlias] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [expiryMode, setExpiryMode] = useState<ExpiryMode>("keep");
  const [customDate, setCustomDate] = useState("");
  const [showOptions, setShowOptions] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { domains, error: domainsError } = useVerifiedDomains(onSessionExpired);
  // "" is the default domain; otherwise the id of one of the user's verified domains.
  const [domainId, setDomainId] = useState("");
  const chosenDomain = domains.find((domain) => String(domain.id) === domainId) ?? null;

  const customizedCount = [
    chosenDomain !== null,
    alias.trim() !== "",
    tags.length > 0,
    expiryMode !== "keep",
  ].filter(Boolean).length;
  const summary = [
    ...(chosenDomain ? [`On ${chosenDomain.hostname}`] : []),
    alias.trim() ? `Alias “${alias.trim()}”` : "Random code",
    tags.length === 0 ? "No tags" : tags.length === 1 ? "1 tag" : `${tags.length} tags`,
    describeExpiryChoice(expiryMode, customDate, defaultExpiryDays),
  ].join(" · ");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const trimmedUrl = url.trim();
    const nextErrors: FieldErrors = {};
    if (!isShortenableUrl(trimmedUrl)) {
      nextErrors.url = "Enter a full web address that starts with http:// or https://.";
    }
    const dateError = customDateError(expiryMode, customDate);
    if (dateError) {
      nextErrors.expiry = dateError;
      setShowOptions(true);
    }
    setErrors(nextErrors);
    setStatus(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const link = await createShortLink(trimmedUrl, {
        requireAccount: true,
        alias: alias.trim() || undefined,
        tags,
        expiresAt: expiryPayload(expiryMode, customDate),
        domainId: chosenDomain?.id,
      });
      setUrl("");
      setDomainId("");
      setAlias("");
      setTags([]);
      setExpiryMode("keep");
      setCustomDate("");
      setShowOptions(false);
      setStatus({ tone: "success", message: `Created ${link.short_url}` });
      onCreated(link);
    } catch (error) {
      if (isSessionExpired(error)) {
        onSessionExpired();
        return;
      }
      if (error instanceof ApiError && error.status === 409) {
        // The alias is taken: open the options so the message shows next to the alias field.
        setErrors({ alias: error.message });
        setShowOptions(true);
        return;
      }
      const message = error instanceof Error ? error.message : "Couldn't create that link right now.";
      setStatus({ tone: "error", message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={submitting} className="flex flex-col gap-4">
      <label htmlFor={urlInputId} className="sr-only">
        Destination URL
      </label>
      <div
        className={`flex flex-col gap-2 rounded-2xl border-2 bg-surface p-2 shadow-hard transition-shadow focus-within:ring-4 focus-within:ring-accent/50 sm:flex-row sm:items-center ${
          errors.url ? "border-pink" : "border-line"
        }`}
      >
        <input
          id={urlInputId}
          name="url"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="Paste a long URL: https://…"
          aria-invalid={Boolean(errors.url)}
          aria-describedby={errors.url ? URL_ERROR_ID : undefined}
          className="min-w-0 flex-1 bg-transparent px-3 py-3 font-mono text-base text-foreground placeholder:text-muted focus:outline-none"
        />
        <button type="submit" disabled={submitting} className={`${buttonClass("primary")} disabled:opacity-70`}>
          {submitting ? "Shortening..." : "Shorten"}
          <ArrowRightIcon width={18} height={18} />
        </button>
      </div>
      {errors.url ? (
        <p id={URL_ERROR_ID} className="flex items-start gap-2 text-sm">
          <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-line bg-pink" />
          {errors.url}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          aria-expanded={showOptions}
          aria-controls={OPTIONS_PANEL_ID}
          onClick={() => setShowOptions((open) => !open)}
          className="inline-flex h-9 items-center gap-2 rounded-full border-2 border-line bg-surface px-3.5 text-sm font-semibold transition-colors hover:bg-lavender-soft"
        >
          <SlidersIcon width={16} height={16} />
          Customize
          {customizedCount > 0 ? (
            <span className="grid size-5 place-items-center rounded-full bg-line text-xs text-surface tabular-nums">
              {customizedCount}
            </span>
          ) : null}
          <ChevronDownIcon
            width={16}
            height={16}
            className={`transition-transform duration-200 ${showOptions ? "rotate-180" : ""}`}
          />
        </button>
        <p className="min-w-0 text-sm text-muted">{summary}</p>
      </div>

      <div
        id={OPTIONS_PANEL_ID}
        hidden={!showOptions}
        className="@container rounded-2xl border-2 border-line bg-surface p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-5 @lg:grid-cols-2">
          {domains.length > 0 ? (
            <SelectField
              label="Domain"
              name="domain"
              value={domainId}
              onChange={setDomainId}
              options={[
                { value: "", label: "Default domain" },
                ...domains.map((domain) => ({ value: String(domain.id), label: domain.hostname })),
              ]}
              className="@lg:col-span-2"
            />
          ) : null}
          {domainsError ? <p className="text-sm text-muted @lg:col-span-2">{domainsError}</p> : null}
          <AliasField
            label="Custom alias (optional)"
            value={alias}
            onChange={setAlias}
            domainId={chosenDomain?.id}
            error={errors.alias}
            hint="3–50 letters, numbers, hyphens or underscores. Leave blank for a random code."
          />
          <ExpiryField
            mode={expiryMode}
            onModeChange={setExpiryMode}
            customDate={customDate}
            onCustomDateChange={setCustomDate}
            keepLabel={`Account default (${describeDefaultExpiry(defaultExpiryDays)})`}
            error={errors.expiry}
          />
          <div className="@lg:col-span-2">
            <TagInput tags={tags} onChange={setTags} suggestions={tagSuggestions} />
          </div>
        </div>
      </div>

      <FormStatus message={status?.message ?? null} tone={status?.tone} />
    </form>
  );
}
