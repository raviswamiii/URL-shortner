"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { FormStatus, SelectField, TextField } from "@/components/forms/fields";
import { ClockIcon } from "@/components/ui/icons";
import { buttonClass, cardClass } from "@/components/ui/styles";
import { updatePreferences } from "@/lib/account";
import { isSessionExpired } from "@/lib/api";
import { describeDefaultExpiry, MAX_EXPIRY_DAYS, PRESET_EXPIRY_DAYS } from "@/lib/expiry";

type DefaultMode = "never" | "preset" | "custom";

const MODE_OPTIONS: { value: DefaultMode; label: string }[] = [
  { value: "never", label: "Never expire" },
  { value: "preset", label: `Expire after ${PRESET_EXPIRY_DAYS} days` },
  { value: "custom", label: "Custom number of days" },
];

function modeFor(days: number | null): DefaultMode {
  if (days === null) return "never";
  return days === PRESET_EXPIRY_DAYS ? "preset" : "custom";
}

/** Account setting: how long new links work unless an expiration is chosen for the link itself. */
export function ExpiryDefaultsCard({ onSessionExpired }: { onSessionExpired: () => void }) {
  const { user, setUser } = useAuth();
  const savedDays = user?.default_expiry_days ?? null;
  const [mode, setMode] = useState<DefaultMode>(modeFor(savedDays));
  const [customDays, setCustomDays] = useState(savedDays !== null ? String(savedDays) : "30");
  const [daysError, setDaysError] = useState<string | undefined>();
  const [status, setStatus] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setStatus(null);

    let days: number | null = null;
    if (mode === "preset") days = PRESET_EXPIRY_DAYS;
    if (mode === "custom") {
      days = Number(customDays);
      if (!Number.isInteger(days) || days < 1 || days > MAX_EXPIRY_DAYS) {
        setDaysError(`Enter a whole number of days from 1 to ${MAX_EXPIRY_DAYS}.`);
        return;
      }
    }
    setDaysError(undefined);

    setSaving(true);
    try {
      const updated = await updatePreferences(days);
      setUser(updated);
      setStatus({
        tone: "success",
        message: `Saved. New links will expire ${describeDefaultExpiry(updated.default_expiry_days)}.`,
      });
    } catch (error) {
      if (isSessionExpired(error)) {
        onSessionExpired();
        return;
      }
      setStatus({
        tone: "error",
        message: error instanceof Error ? error.message : "Couldn't save your default expiration right now.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={`${cardClass} p-5 shadow-hard sm:p-8`}>
      <div className="mb-4 flex items-center gap-3">
        <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl border-2 border-line bg-lavender">
          <ClockIcon width={18} height={18} />
        </span>
        <h2 className="font-display text-xl font-bold">Default expiration</h2>
      </div>
      <p className="mb-5 text-sm leading-relaxed text-muted">
        Applies to new links unless you pick an expiration for the link itself. Existing links keep theirs.
      </p>
      <form onSubmit={handleSubmit} noValidate aria-busy={saving} className="space-y-4">
        <SelectField
          label="New links"
          name="default-expiry"
          value={mode}
          onChange={(event) => {
            setMode(event.target.value as DefaultMode);
            setStatus(null);
          }}
          options={MODE_OPTIONS}
        />
        {mode === "custom" ? (
          <TextField
            label="Days until a new link expires"
            name="default-expiry-days"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_EXPIRY_DAYS}
            step={1}
            value={customDays}
            onChange={(event) => setCustomDays(event.target.value)}
            error={daysError}
          />
        ) : null}
        <button type="submit" disabled={saving} className={`${buttonClass("secondary", "sm")} disabled:opacity-70`}>
          {saving ? "Saving..." : "Save default"}
        </button>
        <FormStatus message={status?.message ?? null} tone={status?.tone} />
      </form>
    </div>
  );
}
