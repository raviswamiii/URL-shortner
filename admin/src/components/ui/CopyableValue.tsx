"use client";

import { useState } from "react";
import { CopyIcon } from "./icons";
import { buttonClass } from "./styles";

type CopyableValueProps = {
  /** The value, shown in a monospace box. */
  value: string;
  /** What it is, for the copy button's accessible name ("temporary password"). */
  label: string;
};

/**
 * A value shown once (a temporary password, a setup code, recovery codes) with a copy button. If the
 * browser refuses the clipboard, the value can still be selected and copied by hand.
 */
export function CopyableValue({ value, label }: CopyableValueProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  return (
    <div>
      <div className="flex items-start gap-3 rounded-2xl border-2 border-line bg-lavender p-4">
        <code className="min-w-0 flex-1 font-mono text-base font-semibold whitespace-pre-wrap select-all [overflow-wrap:anywhere]">
          {value}
        </code>
        <button
          type="button"
          onClick={() => void copy()}
          aria-label={`Copy ${label}`}
          title="Copy"
          className={buttonClass("secondary", "sm")}
        >
          <CopyIcon width={16} height={16} />
          {copyState === "copied" ? "Copied" : "Copy"}
        </button>
      </div>
      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-xs text-muted">
        {copyState === "failed" ? `Couldn't copy. Select the ${label} and copy it yourself.` : null}
      </p>
    </div>
  );
}
