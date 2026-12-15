"use client";

import { useId, useState, type FormEvent } from "react";
import { ArrowRightIcon } from "@/components/ui/icons";
import { isShortenableUrl } from "@/lib/url";
import { buttonClass } from "@/components/ui/styles";

type Status = "idle" | "invalid" | "unavailable";

const messages: Record<Exclude<Status, "idle">, string> = {
  invalid: "Enter a full web address that starts with http:// or https://, like https://example.com/page.",
  unavailable: "That link looks good, but shortening isn't live yet. Nothing was saved.",
};

/** The hero's URL field. It validates the address; actual shortening needs the backend, which doesn't exist yet. */
export function ShortenForm() {
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const inputId = useId();
  const messageId = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(isShortenableUrl(url.trim()) ? "unavailable" : "invalid");
  }

  return (
    <form id="shorten" onSubmit={handleSubmit} noValidate className="scroll-mt-28">
      <label htmlFor={inputId} className="mb-2 block text-sm font-semibold">
        Paste a long URL
      </label>
      {/* The input has no outline of its own; the lime ring on this wrapper shows keyboard focus. */}
      <div
        className={`flex flex-col gap-2 rounded-2xl border-2 bg-surface p-2 shadow-hard transition-[border-color,box-shadow] focus-within:ring-4 focus-within:ring-accent/50 sm:flex-row ${
          status === "invalid" ? "border-pink" : "border-line"
        }`}
      >
        <input
          id={inputId}
          name="url"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            if (status !== "idle") setStatus("idle");
          }}
          placeholder="https://example.com/a-very-long-link"
          aria-invalid={status === "invalid"}
          aria-describedby={status === "idle" ? undefined : messageId}
          className="h-12 min-w-0 flex-1 bg-transparent px-3 font-mono text-sm text-foreground outline-none placeholder:text-muted"
        />
        <button type="submit" className={buttonClass("primary")}>
          Shorten
          <ArrowRightIcon width={18} height={18} />
        </button>
      </div>
      <p id={messageId} role="status" aria-live="polite" className="mt-3 min-h-6 text-sm">
        {status !== "idle" && (
          <span className="inline-flex items-start gap-2">
            <span
              aria-hidden="true"
              className={`mt-1.5 size-2 shrink-0 rounded-full ${status === "invalid" ? "bg-pink" : "bg-accent"}`}
            />
            {messages[status]}
          </span>
        )}
      </p>
    </form>
  );
}
