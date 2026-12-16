"use client";

import { useState, type FormEvent } from "react";
import { FormStatus, TextField } from "@/components/forms/fields";
import { ArrowRightIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { ApiError, isSessionExpired } from "@/lib/api";
import { customDateError, describeDefaultExpiry, expiryPayload, type ExpiryMode } from "@/lib/expiry";
import { createShortLink, type ShortenedLink } from "@/lib/links";
import { isShortenableUrl } from "@/lib/url";
import { AliasField } from "./AliasField";
import { ExpiryField } from "./ExpiryField";
import { TagInput } from "./TagInput";

type FieldErrors = Partial<Record<"url" | "alias" | "expiry", string>>;

type CreateLinkFormProps = {
  /** The account's default expiration in days (null = never), shown on the "keep" choice. */
  defaultExpiryDays: number | null;
  tagSuggestions: string[];
  onCreated: (link: ShortenedLink) => void;
  onSessionExpired: () => void;
};

/** Dashboard form for a new link with an optional custom alias, tags and expiration. */
export function CreateLinkForm({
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
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const trimmedUrl = url.trim();
    const nextErrors: FieldErrors = {};
    if (!isShortenableUrl(trimmedUrl)) {
      nextErrors.url = "Enter a full web address that starts with http:// or https://.";
    }
    const dateError = customDateError(expiryMode, customDate);
    if (dateError) nextErrors.expiry = dateError;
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
      });
      setUrl("");
      setAlias("");
      setTags([]);
      setExpiryMode("keep");
      setCustomDate("");
      setStatus({ tone: "success", message: `Created ${link.short_url}` });
      onCreated(link);
    } catch (error) {
      if (isSessionExpired(error)) {
        onSessionExpired();
        return;
      }
      if (error instanceof ApiError && error.status === 409) {
        setErrors({ alias: error.message });
        return;
      }
      const message = error instanceof Error ? error.message : "Couldn't create that link right now.";
      setStatus({ tone: "error", message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={submitting} className="space-y-5">
      <TextField
        label="Destination URL"
        name="url"
        inputMode="url"
        autoComplete="url"
        spellCheck={false}
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        placeholder="https://example.com/a-very-long-link"
        className="[&_input]:font-mono"
        error={errors.url}
      />
      <div className="grid gap-5 md:grid-cols-2">
        <AliasField
          label="Custom alias (optional)"
          value={alias}
          onChange={setAlias}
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
      </div>
      <TagInput tags={tags} onChange={setTags} suggestions={tagSuggestions} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button type="submit" disabled={submitting} className={`${buttonClass("primary")} disabled:opacity-70`}>
          {submitting ? "Creating..." : "Create short link"}
          <ArrowRightIcon width={18} height={18} />
        </button>
        <FormStatus message={status?.message ?? null} tone={status?.tone} />
      </div>
    </form>
  );
}
