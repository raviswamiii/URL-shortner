"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { BreakableUrl } from "@/components/ui/BreakableUrl";
import { ArrowRightIcon, CheckIcon, CopyIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import { ApiError } from "@/lib/api";
import { createShortLink, type ShortenedLink } from "@/lib/links";
import { isShortenableUrl } from "@/lib/url";

type FormState =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "error"; message: string }
  | { kind: "success"; link: ShortenedLink };

const INVALID_URL_MESSAGE =
  "Enter a full web address that starts with http:// or https://, like https://example.com/page.";

type ShortenFormProps = {
  onCreated?: (link: ShortenedLink) => void;
  /** Save links to the signed-in account only; an expired session fails instead of going anonymous. */
  requireAccount?: boolean;
  /** Called when the backend reports the session expired (401), instead of showing an inline error. */
  onSessionExpired?: () => void;
};

/** The URL shortening form, connected to the FastAPI backend. */
export function ShortenForm({ onCreated, requireAccount = false, onSessionExpired }: ShortenFormProps = {}) {
  const [url, setUrl] = useState("");
  const [state, setState] = useState<FormState>({ kind: "idle" });
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const messageId = useId();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.kind === "submitting") return;

    const trimmed = url.trim();
    if (!isShortenableUrl(trimmed)) {
      setState({ kind: "error", message: INVALID_URL_MESSAGE });
      inputRef.current?.focus();
      return;
    }

    setCopied(false);
    setCopyError(null);
    setState({ kind: "submitting" });

    try {
      const link = await createShortLink(trimmed, { requireAccount });
      setState({ kind: "success", link });
      onCreated?.(link);
    } catch (error) {
      if (onSessionExpired && error instanceof ApiError && error.status === 401) {
        setState({ kind: "idle" });
        onSessionExpired();
        return;
      }
      const message =
        error instanceof Error ? error.message : "Couldn't shorten that link right now. Please try again.";
      setState({ kind: "error", message });
    }
  }

  async function handleCopy(shortUrl: string) {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(shortUrl);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setCopyError("Couldn't copy automatically. Select and copy the link manually.");
    }
  }

  const isError = state.kind === "error";
  const isSubmitting = state.kind === "submitting";

  return (
    <form id="shorten" onSubmit={handleSubmit} noValidate aria-busy={isSubmitting} className="scroll-mt-28">
      <label htmlFor={inputId} className="mb-2 block text-sm font-semibold">
        Paste a long URL
      </label>
      {/* The input has no outline of its own; the lime ring on this wrapper shows keyboard focus. */}
      <div
        className={`flex flex-col gap-2 rounded-2xl border-2 bg-surface p-2 shadow-hard transition-[border-color,box-shadow] focus-within:ring-4 focus-within:ring-accent/50 sm:flex-row ${
          isError ? "border-pink" : "border-line"
        }`}
      >
        <input
          ref={inputRef}
          id={inputId}
          name="url"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            if (state.kind !== "idle") {
              setState({ kind: "idle" });
              setCopied(false);
              setCopyError(null);
            }
          }}
          placeholder="https://example.com/a-very-long-link"
          aria-invalid={isError}
          aria-describedby={isError ? messageId : undefined}
          className="h-12 min-w-0 flex-1 bg-transparent px-3 font-mono text-sm text-foreground outline-none placeholder:text-muted"
        />
        <button type="submit" disabled={isSubmitting} className={`${buttonClass("primary")} disabled:opacity-70`}>
          {isSubmitting ? "Shortening..." : "Shorten"}
          <ArrowRightIcon width={18} height={18} />
        </button>
      </div>

      <div id={messageId} className="mt-3 min-h-6 text-sm">
        {state.kind === "error" && (
          <p role="status" aria-live="polite" className="inline-flex items-start gap-2">
            <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-pink" />
            {state.message}
          </p>
        )}

        {state.kind === "success" && (
          <div className="rounded-2xl border-2 border-line bg-surface p-3.5 shadow-hard-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p role="status" aria-live="polite" className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Your short link
                </p>
                <a
                  href={state.link.short_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 block font-mono text-sm font-semibold text-foreground underline decoration-accent decoration-2 underline-offset-4 wrap-anywhere"
                >
                  <BreakableUrl text={state.link.short_url} />
                </a>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(state.link.short_url)}
                className={`${buttonClass("secondary", "sm")} shrink-0`}
              >
                {copied ? <CheckIcon width={16} height={16} /> : <CopyIcon width={16} height={16} />}
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
            {copyError && <p className="mt-2 text-xs text-muted">{copyError}</p>}
          </div>
        )}
      </div>
    </form>
  );
}
