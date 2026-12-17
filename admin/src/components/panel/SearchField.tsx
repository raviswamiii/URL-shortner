"use client";

import { useId } from "react";
import { SearchIcon } from "@/components/ui/icons";

type SearchFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
};

/** Search box for list filters, styled like the other fields. */
export function SearchField({ label, value, onChange, placeholder, className = "" }: SearchFieldProps) {
  const id = useId();
  return (
    <div role="search" className={className}>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <div className="relative mt-2">
        <SearchIcon
          width={18}
          height={18}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
        />
        <input
          id={id}
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          maxLength={200}
          className="h-[3.25rem] w-full rounded-xl border-2 border-line bg-surface pr-3 pl-10 text-base text-foreground placeholder:text-muted transition-shadow focus:shadow-hard-sm"
        />
      </div>
    </div>
  );
}
