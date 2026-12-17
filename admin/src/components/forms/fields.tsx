// Copied from frontend/src/components/forms/fields.tsx. Keep the two copies in sync (ADR-014).
"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { ChevronDownIcon } from "@/components/ui/icons";
import { ListboxPopup, listboxOptionId, type ListboxOption } from "./listbox";

/** Exported for custom controls (tag input, alias checker) that must match these fields. */
export const labelClass = "block text-sm font-semibold";
export const controlClass =
  "mt-2 w-full rounded-xl border-2 border-line bg-surface px-4 py-3 text-base text-foreground placeholder:text-muted transition-shadow focus:shadow-hard-sm aria-invalid:bg-pink/20";

/** Square marker + text, shared by error and result messages. */
function MarkedText({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  return (
    <span className="inline-flex items-start gap-2">
      <span
        aria-hidden="true"
        className={`mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-line ${
          tone === "error" ? "bg-pink" : "bg-accent"
        }`}
      />
      {children}
    </span>
  );
}

/** Ids and aria attributes linking a control to its hint and error message. Shared with `DateField`. */
export function useFieldIds(name: string, hint?: string, error?: string) {
  const baseId = `${useId()}-${name}`;
  const hintId = `${baseId}-hint`;
  const errorId = `${baseId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return { id: baseId, hintId, errorId, describedBy };
}

export function FieldMessages({ hint, hintId, error, errorId }: { hint?: string; hintId: string; error?: string; errorId: string }) {
  return (
    <>
      {hint ? (
        <p id={hintId} className="mt-2 text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-2 text-sm">
          <MarkedText tone="error">{error}</MarkedText>
        </p>
      ) : null}
    </>
  );
}

type FieldBaseProps = {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  className?: string;
};

export function TextField({
  label,
  name,
  error,
  hint,
  className,
  ...inputProps
}: FieldBaseProps & Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "className">) {
  const { id, hintId, errorId, describedBy } = useFieldIds(name, hint, error);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={controlClass}
        {...inputProps}
      />
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
}

export function TextAreaField({
  label,
  name,
  error,
  hint,
  className,
  ...textareaProps
}: FieldBaseProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "name" | "className">) {
  const { id, hintId, errorId, describedBy } = useFieldIds(name, hint, error);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`${controlClass} resize-y`}
        {...textareaProps}
      />
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
}

type SelectFieldProps = Omit<FieldBaseProps, "error" | "hint"> & {
  /** Plain strings are both value and label; use { value, label } when they differ. */
  options: readonly (string | ListboxOption)[];
  /** Controlled value; pair it with `onChange`. Leave out to let the field keep its own value. */
  value?: string;
  /** Starting value when uncontrolled; defaults to the first option. */
  defaultValue?: string;
  onChange?: (value: string) => void;
};

/** Gap after the last typed character before type-to-find starts a new search. */
const TYPEAHEAD_RESET_MS = 500;

/**
 * Dropdown styled like the other fields, replacing the browser's native `<select>` list.
 * Follows the WAI-ARIA "select-only combobox" pattern: focus stays on the button, the arrow
 * keys, Home and End move through the options, Enter or Space picks one, Escape closes, and
 * typing jumps to a matching option. A hidden input carries the value in form submissions.
 */
export function SelectField({ label, name, options, value, defaultValue, onChange, className }: SelectFieldProps) {
  const items = options.map((option) => (typeof option === "string" ? { value: option, label: option } : option));
  const { id } = useFieldIds(name);
  const labelId = `${id}-label`;
  const listId = `${id}-list`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const typeaheadRef = useRef({ text: "", timer: 0 });

  const [ownValue, setOwnValue] = useState(defaultValue ?? items[0]?.value ?? "");
  const currentValue = value ?? ownValue;
  const selectedIndex = Math.max(
    0,
    items.findIndex((item) => item.value === currentValue),
  );
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const lastIndex = items.length - 1;

  useEffect(() => {
    const typeahead = typeaheadRef.current;
    return () => window.clearTimeout(typeahead.timer);
  }, []);

  function openList(index = selectedIndex) {
    setActiveIndex(index);
    setOpen(true);
  }

  function choose(index: number) {
    const next = items[index]?.value;
    setOpen(false);
    if (next === undefined || next === currentValue) return;
    if (value === undefined) setOwnValue(next);
    onChange?.(next);
  }

  /** Finds the next option whose label starts with what was typed in the last half second. */
  function typeToFind(character: string) {
    const typeahead = typeaheadRef.current;
    window.clearTimeout(typeahead.timer);
    typeahead.text += character.toLowerCase();
    typeahead.timer = window.setTimeout(() => (typeahead.text = ""), TYPEAHEAD_RESET_MS);

    const from = open ? activeIndex : selectedIndex;
    // A repeated single letter cycles through the options with that letter.
    const start = typeahead.text.length === 1 ? from + 1 : from;
    const ordered = [...items.slice(start), ...items.slice(0, start)];
    const match = ordered.find((item) => item.label.toLowerCase().startsWith(typeahead.text));
    if (!match) return;
    const index = items.indexOf(match);
    if (open) setActiveIndex(index);
    else choose(index);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (open) setActiveIndex((index) => Math.min(index + 1, lastIndex));
        else openList();
        return;
      case "ArrowUp":
        event.preventDefault();
        if (open) setActiveIndex((index) => Math.max(index - 1, 0));
        else openList();
        return;
      case "Home":
        event.preventDefault();
        openList(0);
        return;
      case "End":
        event.preventDefault();
        openList(lastIndex);
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        if (open) choose(activeIndex);
        else openList();
        return;
      case "Escape":
        if (!open) return;
        // Close only the list, not a dialog the field sits in.
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        return;
      case "Tab":
        setOpen(false);
        return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typeToFind(event.key);
    }
  }

  return (
    <div className={className}>
      {/* Not `htmlFor`: a label "clicks" the button it points to, which would open the list. */}
      <span id={labelId} onClick={() => buttonRef.current?.focus()} className={labelClass}>
        {label}
      </span>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={labelId}
        aria-activedescendant={open ? listboxOptionId(listId, activeIndex) : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={handleKeyDown}
        onBlur={() => setOpen(false)}
        className={`${controlClass} flex items-center justify-between gap-3 text-left`}
      >
        <span className="min-w-0 truncate">{items[selectedIndex]?.label}</span>
        <ChevronDownIcon
          width={18}
          height={18}
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </button>
      <input type="hidden" name={name} value={currentValue} />
      <ListboxPopup
        id={listId}
        labelledBy={labelId}
        open={open}
        anchorRef={buttonRef}
        options={items}
        activeIndex={activeIndex}
        selectedIndex={selectedIndex}
        onActiveChange={setActiveIndex}
        onSelect={choose}
      />
    </div>
  );
}

export function CheckboxField({
  label,
  name,
  error,
  className,
  ...inputProps
}: Omit<FieldBaseProps, "label" | "hint"> & {
  /** Label content; may contain links. */
  label: ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "className" | "type">) {
  const { id, errorId, describedBy } = useFieldIds(name, undefined, error);
  return (
    <div className={className}>
      <div className="flex items-start gap-3">
        <input
          id={id}
          name={name}
          type="checkbox"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className="mt-0.5 size-5 shrink-0 cursor-pointer rounded-md border-2 border-line accent-accent"
          {...inputProps}
        />
        <label htmlFor={id} className="text-sm leading-relaxed">
          {label}
        </label>
      </div>
      <FieldMessages hintId="" error={error} errorId={errorId} />
    </div>
  );
}

/** Polite live region for the form's overall result, announced by screen readers. */
export function FormStatus({
  message,
  tone = "success",
}: {
  message: string | null;
  tone?: "error" | "success";
}) {
  return (
    <p role="status" aria-live="polite" className="text-sm">
      {message ? <MarkedText tone={tone}>{message}</MarkedText> : null}
    </p>
  );
}

/** Outlined card that frames a form; its hard shadow marks it as the page's main interactive element. */
export const formCardClass = "rounded-3xl border-2 border-line bg-surface p-6 shadow-hard-lg sm:p-8";
