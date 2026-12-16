"use client";

import { DateField } from "@/components/forms/date-field";
import { SelectField } from "@/components/forms/fields";
import { MAX_EXPIRY_DAYS, PRESET_EXPIRY_DAYS, toDateInputValue, type ExpiryMode } from "@/lib/expiry";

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
  // The calendar offers today up to the same 10-year limit as the account default.
  const today = new Date();

  return (
    <div className="space-y-4">
      <SelectField
        label="Expiration"
        name="expiry"
        value={mode}
        onChange={(next) => onModeChange(next as ExpiryMode)}
        options={options}
      />
      {mode === "custom" ? (
        <DateField
          label="Stops working after"
          name="expiry-date"
          value={customDate}
          min={toDateInputValue(today)}
          max={toDateInputValue(new Date(today.getFullYear(), today.getMonth(), today.getDate() + MAX_EXPIRY_DAYS))}
          onChange={onCustomDateChange}
          error={error}
          hint="The link works until the end of this day, in your time zone."
        />
      ) : null}
    </div>
  );
}
