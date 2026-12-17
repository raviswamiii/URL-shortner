"use client";

import { useCopyText } from "@/components/dashboard/useCopyText";
import { Dialog } from "@/components/ui/Dialog";
import { CheckIcon, CopyIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import type { CreatedApiKey } from "@/lib/apiKeys";

type NewApiKeyDialogProps = {
  /** The key just created; null keeps the dialog closed. */
  created: CreatedApiKey | null;
  /** Must drop the key: it is never shown again. */
  onClose: () => void;
};

/**
 * Shows a new key once, with Copy. The key lives only in the parent's state while this is open:
 * it is never logged, stored or sent anywhere else, and closing the dialog forgets it.
 */
export function NewApiKeyDialog({ created, onClose }: NewApiKeyDialogProps) {
  return (
    <Dialog open={created !== null} onClose={onClose} title="Copy your new API key">
      {created ? <NewKey created={created} onDone={onClose} /> : null}
    </Dialog>
  );
}

function NewKey({ created, onDone }: { created: CreatedApiKey; onDone: () => void }) {
  const { copied, copy } = useCopyText();
  const inputId = `new-api-key-${created.api_key.id}`;

  return (
    <div className="space-y-5">
      <p className="rounded-2xl border-2 border-line bg-pink/40 px-4 py-3 text-sm leading-relaxed dark:bg-pink/15">
        <strong className="font-semibold">This is the only time the key is shown.</strong> Store it somewhere safe,
        such as a password manager or your app&apos;s secret settings. If you lose it, revoke it and create a new one.
      </p>
      <div>
        <label htmlFor={inputId} className="block text-sm font-semibold">
          {created.api_key.name} · {created.api_key.access === "full" ? "Full access" : "Read only"}
        </label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id={inputId}
            readOnly
            value={created.secret}
            onFocus={(event) => event.currentTarget.select()}
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 rounded-xl border-2 border-line bg-lavender-soft px-4 py-3 font-mono text-sm text-foreground"
          />
          <button
            type="button"
            onClick={() => void copy(created.secret)}
            className={`${buttonClass("primary", "sm")} shrink-0`}
          >
            {copied ? <CheckIcon width={16} height={16} /> : <CopyIcon width={16} height={16} />}
            {copied ? "Copied" : "Copy key"}
          </button>
        </div>
        <p role="status" aria-live="polite" className="sr-only">
          {copied ? "Key copied to the clipboard." : ""}
        </p>
      </div>
      <p className="text-sm leading-relaxed text-muted">
        Send it with each request as <code className="font-mono">Authorization: Bearer</code> followed by the key.
        Keep it out of web pages and public code.
      </p>
      <div className="flex justify-end">
        <button type="button" onClick={onDone} className={buttonClass("secondary", "sm")}>
          I&apos;ve saved it
        </button>
      </div>
    </div>
  );
}
