"use client";

import { SelectField, TextField } from "@/components/forms/fields";
import { PRESET_EXPIRY_DAYS, toDateInputValue, type ExpiryMode } from "@/lib/expiry";

type ExpiryFieldProps = {
  mode: ExpiryMode;
  onModeChange: (mode: ExpiryMode) => void;
  customDate: string;
  onCustomDateChange: (value: string) => void;
  /** Label of the "keep" choice, e.g. "Account default (never)" or "Keep current (Mar 4, 2027)". */
  keepLabel: string;
  error?: string;
};

/** Expiration picker for one link: keep / never / 90 days / a custom date. */
export function ExpiryField({
  mode,
  onModeChange,
  customDate,
  onCustomDateChange,
  keepLabel,
  error,
}: ExpiryFieldProps) {
  const options: { value: ExpiryMode; label: string }[] = [
    { value: "keep", label: keepLabel },
    { value: "never", label: "Never expires" },
    { value: "preset", label: `${PRESET_EXPIRY_DAYS} days from now` },
    { value: "custom", label: "Custom date" },
  ];

  return (
    <div className="space-y-4">
      <SelectField
        label="Expiration"
        name="expiry"
        value={mode}
        onChange={(event) => onModeChange(event.target.value as ExpiryMode)}
        options={options}
      />
      {mode === "custom" ? (
        <TextField
          label="Stops working after"
          name="expiry-date"
          type="date"
          value={customDate}
          min={toDateInputValue(new Date())}
          onChange={(event) => onCustomDateChange(event.target.value)}
          error={error}
          hint="The link works until the end of this day, in your time zone."
        />
      ) : null}
    </div>
  );
}
