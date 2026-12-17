// Copied from frontend/src/components/forms/useValidatedForm.ts. Keep the two copies in sync (ADR-014).
"use client";

import { useState, type FormEvent } from "react";

export type FieldErrors<Field extends string> = Partial<Record<Field, string>>;

/**
 * Submit and change handling shared by the site's forms.
 *
 * On submit it runs `validate`, shows the errors and moves focus to the first invalid field
 * (in `fieldOrder`). When there are no errors, `isValidSubmit` becomes true (and `onValid`,
 * when supplied, runs with the submitted FormData). Editing a field clears that field's error
 * and the result message.
 */
export function useValidatedForm<Field extends string>(
  validate: (formData: FormData) => FieldErrors<Field>,
  fieldOrder: readonly Field[],
  onValid?: (formData: FormData) => void | Promise<void>,
) {
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [isValidSubmit, setIsValidSubmit] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const nextErrors = validate(formData);
    setErrors(nextErrors);

    const firstInvalid = fieldOrder.find((field) => nextErrors[field]);
    if (firstInvalid) {
      setIsValidSubmit(false);
      const element = form.elements.namedItem(firstInvalid);
      if (element instanceof HTMLElement) element.focus();
      return;
    }
    setIsValidSubmit(true);
    if (onValid) {
      void onValid(formData);
    }
  }

  function handleChange(event: FormEvent<HTMLFormElement>) {
    const { name } = event.target as HTMLInputElement;
    if (name in errors) {
      setErrors((current) => {
        const next = { ...current };
        delete next[name as Field];
        return next;
      });
    }
    setIsValidSubmit(false);
  }

  return { errors, isValidSubmit, handleSubmit, handleChange };
}

/** Reads a text field from submitted form data, trimmed. Missing fields read as an empty string. */
export function readField(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}
