"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { controlClass, labelClass } from "@/components/forms/fields";
import { ListboxPopup, listboxOptionId } from "@/components/forms/listbox";
import { CloseIcon } from "@/components/ui/icons";

/** Same limits as the backend; it also checks the allowed characters and explains any problem. */
const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 32;
const MAX_SUGGESTIONS = 8;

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

/** Existing tags that match what is being typed, closest matches first. */
function matchingSuggestions(suggestions: string[], used: string[], draft: string): string[] {
  const query = normalizeTag(draft);
  const unused = suggestions.filter((tag) => !used.includes(tag));
  if (!query) return unused.slice(0, MAX_SUGGESTIONS);
  const startsWith = unused.filter((tag) => tag.startsWith(query));
  const contains = unused.filter((tag) => !tag.startsWith(query) && tag.includes(query));
  return [...startsWith, ...contains].slice(0, MAX_SUGGESTIONS);
}

/**
 * Tag editor: type a tag and press Enter or comma; remove one with its × button or Backspace.
 * While typing, the account's existing tags are offered in a list (WAI-ARIA combobox with list
 * autocomplete): arrow keys move through it, Enter picks the highlighted tag, Escape closes it.
 */
export function TagInput({ tags, onChange, suggestions, error }: TagInputProps) {
  const [draft, setDraft] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const labelId = useId();
  const listId = useId();
  const messageId = useId();

  const matches = matchingSuggestions(suggestions, tags, draft);
  const showList = listOpen && matches.length > 0;
  const highlighted = activeIndex < matches.length ? activeIndex : -1;

  /** Adds a tag, or explains why it can't be added. */
  function addTag(raw: string) {
    setListOpen(false);
    setActiveIndex(-1);
    const tag = normalizeTag(raw);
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
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setListOpen(true);
        setActiveIndex(showList ? Math.min(highlighted + 1, matches.length - 1) : 0);
        return;
      case "ArrowUp":
        if (!showList) return;
        event.preventDefault();
        setActiveIndex(Math.max(highlighted - 1, 0));
        return;
      case "Escape":
        if (!showList) return;
        // Close only the suggestions, not a dialog the field sits in.
        event.preventDefault();
        event.stopPropagation();
        setListOpen(false);
        return;
      case "Enter":
      case ",":
        // Enter would otherwise submit the whole form.
        event.preventDefault();
        addTag(event.key === "Enter" && showList && highlighted >= 0 ? matches[highlighted] : draft);
        return;
      case "Backspace":
        if (draft === "" && tags.length > 0) onChange(tags.slice(0, -1));
        return;
    }
  }

  function removeTag(tag: string) {
    onChange(tags.filter((current) => current !== tag));
    setLocalError(null);
  }

  const shownError = localError ?? error;

  return (
    <div>
      <label id={labelId} htmlFor={inputId} className={labelClass}>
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
        ref={inputRef}
        id={inputId}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && highlighted >= 0 ? listboxOptionId(listId, highlighted) : undefined}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setLocalError(null);
          setListOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        // Adding on blur keeps a typed tag when the user moves straight to Save.
        onBlur={() => addTag(draft)}
        autoComplete="off"
        maxLength={MAX_TAG_LENGTH + 8}
        placeholder={tags.length >= MAX_TAGS ? "Tag limit reached" : "campaign, newsletter..."}
        disabled={tags.length >= MAX_TAGS}
        aria-invalid={Boolean(shownError)}
        aria-describedby={messageId}
        className={`${controlClass} disabled:opacity-60`}
      />
      <ListboxPopup
        id={listId}
        labelledBy={labelId}
        open={showList}
        anchorRef={inputRef}
        options={matches.map((tag) => ({ value: tag, label: tag }))}
        activeIndex={highlighted}
        onActiveChange={setActiveIndex}
        onSelect={(index) => addTag(matches[index])}
      />
      <p id={messageId} className="mt-2 text-sm text-muted">
        {shownError ?? `Press Enter or comma to add a tag. Up to ${MAX_TAGS} tags.`}
      </p>
    </div>
  );
}
