"use client";

import { useEffect, useState } from "react";
import { TextField } from "@/components/forms/fields";
import { checkAliasAvailability } from "@/lib/links";

const CHECK_DELAY_MS = 400;

type Availability =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "available" }
  | { kind: "unavailable"; reason: string }
  | { kind: "error"; message: string };

type CheckResult = { key: string; availability: Availability };

/**
 * Checks the alias with the backend after typing pauses. The backend owns the alias rules, so
 * format problems and reserved words come back as the `reason` instead of being repeated here.
 */
function useAliasAvailability(alias: string, currentAlias?: string, domainId?: number): Availability {
  const trimmed = alias.trim();
  const needsCheck = trimmed !== "" && trimmed !== currentAlias;
  // Aliases are unique per domain, so a result only counts for the domain it was checked on.
  const key = `${domainId ?? "default"}:${trimmed}`;
  const [result, setResult] = useState<CheckResult | null>(null);

  useEffect(() => {
    if (!needsCheck) return;
    let active = true;
    const timer = window.setTimeout(() => {
      checkAliasAvailability(trimmed, domainId)
        .then(({ available, reason }) => {
          if (!active) return;
          setResult({
            key,
            availability: available
              ? { kind: "available" }
              : { kind: "unavailable", reason: reason ?? "That alias isn't available." },
          });
        })
        .catch((error: unknown) => {
          if (!active) return;
          const message = error instanceof Error ? error.message : "Couldn't check that alias right now.";
          setResult({ key, availability: { kind: "error", message } });
        });
    }, CHECK_DELAY_MS);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [trimmed, needsCheck, domainId, key]);

  if (!needsCheck) return { kind: "idle" };
  // A result for an older value means the check for the current value hasn't finished yet.
  if (result?.key !== key) return { kind: "checking" };
  return result.availability;
}

type AliasFieldProps = {
  /** "Custom alias (optional)" when creating; plain "Alias" in the editor, where one is required. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The link's alias today (editor only); it is not checked, since it belongs to this link. */
  currentAlias?: string;
  /** Error from submitting the form, such as an alias taken a moment ago. */
  error?: string;
  hint: string;
  /** Branded domain the alias is for; leave out for the default domain. */
  domainId?: number;
};

/** Custom alias input that reports whether the alias is free while the user types. */
export function AliasField({ label, value, onChange, currentAlias, error, hint, domainId }: AliasFieldProps) {
  const availability = useAliasAvailability(value, currentAlias, domainId);

  let status = hint;
  if (availability.kind === "checking") status = "Checking availability...";
  if (availability.kind === "available") status = "Available.";
  if (availability.kind === "error") status = availability.message;

  return (
    <div>
      <TextField
        label={label}
        name="alias"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        maxLength={50}
        placeholder="spring-sale"
        className="[&_input]:font-mono"
        error={error ?? (availability.kind === "unavailable" ? availability.reason : undefined)}
        hint={status}
      />
      {/* Announces the result of the background check without moving focus. */}
      <p role="status" aria-live="polite" className="sr-only">
        {availability.kind === "available" ? "Alias available." : ""}
        {availability.kind === "unavailable" ? availability.reason : ""}
      </p>
    </div>
  );
}
