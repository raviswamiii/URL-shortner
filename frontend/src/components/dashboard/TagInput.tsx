"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { controlClass, labelClass } from "@/components/forms/fields";
import { CloseIcon } from "@/components/ui/icons";

/** Same limits as the backend; it also checks the allowed characters and explains any problem. */
const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 32;

type TagInputProps = {
  tags: string[];
  onChange: (tags: string[]) => void;
  /** Tags already used on the account, offered while typing. */
  suggestions: string[];
  error?: string;
};

function normalizeTag(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Tag editor: type a tag and press Enter or comma; remove one with its × button or Backspace. */
export function TagInput({ tags, onChange, suggestions, error }: TagInputProps) {
  const [draft, setDraft] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const inputId = useId();
  const listId = useId();
  const messageId = useId();

  /** Adds the typed tag, or explains why it can't be added. Also runs on blur, so a typed tag isn't lost. */
  function commitDraft() {
    const tag = normalizeTag(draft);
    if (!tag) return;
    if (tags.includes(tag)) {
      setDraft("");
      return;
    }
    if (tags.length >= MAX_TAGS) {
      setLocalError(`A link can have up to ${MAX_TAGS} tags.`);
      return;
    }
    if (tag.length > MAX_TAG_LENGTH) {
      setLocalError(`Keep each tag to ${MAX_TAG_LENGTH} characters or fewer.`);
      return;
    }
    onChange([...tags, tag]);
    setDraft("");
    setLocalError(null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      // Enter would otherwise submit the whole form.
      event.preventDefault();
      commitDraft();
      return;
    }
    if (event.key === "Backspace" && draft === "" && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  }

  function removeTag(tag: string) {
    onChange(tags.filter((current) => current !== tag));
    setLocalError(null);
  }

  const shownError = localError ?? error;
  const unusedSuggestions = suggestions.filter((tag) => !tags.includes(tag));

  return (
    <div>
      <label htmlFor={inputId} className={labelClass}>
        Tags (optional)
      </label>
      {tags.length > 0 ? (
        <ul aria-label="Tags on this link" className="mt-2 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li
              key={tag}
              className="inline-flex items-center gap-1 rounded-full border-2 border-line bg-lavender py-0.5 pr-1 pl-3 text-sm font-semibold"
            >
              {tag}
              <button
                type="button"
                onClick={() => removeTag(tag)}
                aria-label={`Remove tag ${tag}`}
                className="rounded-full p-0.5 text-muted transition-colors hover:text-foreground"
              >
                <CloseIcon width={14} height={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        id={inputId}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setLocalError(null);
        }}
        onKeyDown={handleKeyDown}
        onBlur={commitDraft}
        list={unusedSuggestions.length > 0 ? listId : undefined}
        autoComplete="off"
        maxLength={MAX_TAG_LENGTH + 8}
        placeholder={tags.length >= MAX_TAGS ? "Tag limit reached" : "campaign, newsletter..."}
        disabled={tags.length >= MAX_TAGS}
        aria-invalid={Boolean(shownError)}
        aria-describedby={messageId}
        className={`${controlClass} disabled:opacity-60`}
      />
      <datalist id={listId}>
        {unusedSuggestions.map((tag) => (
          <option key={tag} value={tag} />
        ))}
      </datalist>
      <p id={messageId} className="mt-2 text-sm text-muted">
        {shownError ?? `Press Enter or comma to add a tag. Up to ${MAX_TAGS} tags.`}
      </p>
    </div>
  );
}
