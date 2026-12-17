"use client";

import { useState, type FormEvent } from "react";
import { FormStatus, TextField } from "@/components/forms/fields";
import { Dialog } from "@/components/ui/Dialog";
import { buttonClass } from "@/components/ui/styles";
import { ApiError, isSessionExpired } from "@/lib/api";
import { customDateError, expiryPayload, formatDate, type ExpiryMode } from "@/lib/expiry";
import { updateLink, type LinkChanges, type ShortenedLink } from "@/lib/links";
import { isShortenableUrl } from "@/lib/url";
import { AliasField } from "./AliasField";
import { ExpiryField } from "./ExpiryField";
import { TagInput } from "./TagInput";

type FieldErrors = Partial<Record<"url" | "alias" | "expiry", string>>;

type LinkEditorDialogProps = {
  /** The link being edited; null keeps the dialog closed. */
  link: ShortenedLink | null;
  tagSuggestions: string[];
  onClose: () => void;
  onSaved: (link: ShortenedLink) => void;
  onSessionExpired: () => void;
};

/** Dialog for changing a link's destination, alias, tags and expiration. */
export function LinkEditorDialog({ link, tagSuggestions, onClose, onSaved, onSessionExpired }: LinkEditorDialogProps) {
  return (
    <Dialog open={link !== null} onClose={onClose} title="Edit link">
      {link ? (
        <LinkEditorForm
          link={link}
          tagSuggestions={tagSuggestions}
          onCancel={onClose}
          onSaved={onSaved}
          onSessionExpired={onSessionExpired}
        />
      ) : null}
    </Dialog>
  );
}

function sameTags(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((tag, index) => tag === b[index]);
}

type LinkEditorFormProps = {
  link: ShortenedLink;
  tagSuggestions: string[];
  onCancel: () => void;
  onSaved: (link: ShortenedLink) => void;
  onSessionExpired: () => void;
};

function LinkEditorForm({ link, tagSuggestions, onCancel, onSaved, onSessionExpired }: LinkEditorFormProps) {
  const [url, setUrl] = useState(link.url);
  const [alias, setAlias] = useState(link.short_code);
  const [tags, setTags] = useState(link.tags);
  const [expiryMode, setExpiryMode] = useState<ExpiryMode>("keep");
  const [customDate, setCustomDate] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const trimmedAlias = alias.trim();
  const isRenaming = trimmedAlias !== "" && trimmedAlias !== link.short_code;
  const currentExpiry = link.expires_at
    ? `${link.status === "expired" ? "expired" : "expires"} ${formatDate(link.expires_at)}`
    : "never expires";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const trimmedUrl = url.trim();
    const nextErrors: FieldErrors = {};
    if (!isShortenableUrl(trimmedUrl)) {
      nextErrors.url = "Enter a full web address that starts with http:// or https://.";
    }
    if (!trimmedAlias) nextErrors.alias = "Enter an alias. Every link needs one.";
    const dateError = customDateError(expiryMode, customDate);
    if (dateError) nextErrors.expiry = dateError;
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    // Send only what changed, so an unchanged alias or expiry is never rewritten.
    const changes: LinkChanges = {};
    if (trimmedUrl !== link.url) changes.url = trimmedUrl;
    if (isRenaming) changes.alias = trimmedAlias;
    if (!sameTags(tags, link.tags)) changes.tags = tags;
    const expiresAt = expiryPayload(expiryMode, customDate);
    if (expiresAt !== undefined) changes.expires_at = expiresAt;

    if (Object.keys(changes).length === 0) {
      onCancel();
      return;
    }

    setSaving(true);
    try {
      onSaved(await updateLink(link.id, changes));
    } catch (error) {
      if (isSessionExpired(error)) {
        onSessionExpired();
        return;
      }
      if (error instanceof ApiError && error.status === 409) {
        setErrors({ alias: error.message });
        return;
      }
      if (error instanceof ApiError && error.status === 404) {
        setFormError("This link no longer exists. It may have been deleted in another window.");
        return;
      }
      setFormError(error instanceof Error ? error.message : "Couldn't save your changes right now.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={saving} className="space-y-5">
      <TextField
        label="Destination URL"
        name="url"
        inputMode="url"
        spellCheck={false}
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        className="[&_input]:font-mono"
        error={errors.url}
      />
      <div>
        <AliasField
          label="Alias"
          value={alias}
          onChange={setAlias}
          currentAlias={link.short_code}
          domainId={link.domain_id ?? undefined}
          error={errors.alias}
          hint="3–50 letters, numbers, hyphens or underscores."
        />
        {isRenaming ? (
          <p className="mt-3 rounded-xl border-2 border-line bg-pink/30 p-3 text-sm">
            Renaming gives this link a new address. The old one,{" "}
            <span className="font-mono font-semibold wrap-anywhere">{link.short_url}</span>, will stop working
            and anyone could claim it.
          </p>
        ) : null}
      </div>
      <TagInput tags={tags} onChange={setTags} suggestions={tagSuggestions} />
      <ExpiryField
        mode={expiryMode}
        onModeChange={setExpiryMode}
        customDate={customDate}
        onCustomDateChange={setCustomDate}
        keepLabel={`Keep current (${currentExpiry})`}
        error={errors.expiry}
      />
      <FormStatus message={formError} tone="error" />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className={buttonClass("secondary", "sm")}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className={`${buttonClass("primary", "sm")} disabled:opacity-70`}>
          {saving ? "Saving..." : "Save changes"}
        </button>
      </div>
    </form>
  );
}
