import type { ReactNode } from "react";

/** Short code inside running text, e.g. a header name or a field name. */
export function InlineCode({ children }: { children: ReactNode }) {
  return (
    // nowrap: a chip split across two lines (e.g. "Retry-" / "After") pokes past the text column.
    // Inline code here is short (the longest, the base URL, fits a 320px screen).
    <code className="whitespace-nowrap rounded-md border-2 border-line/15 bg-lavender-soft px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">
      {children}
    </code>
  );
}

type CodeBlockProps = {
  code: string;
  /** Optional label above the code, such as "Request" or "Response". */
  label?: string;
};

/** Multi-line code sample. Dark in both themes so samples look the same everywhere. */
export function CodeBlock({ code, label }: CodeBlockProps) {
  return (
    <figure className="min-w-0 overflow-hidden rounded-2xl border-2 border-line bg-footer text-footer-foreground shadow-hard-sm">
      {label ? (
        <figcaption className="border-b border-footer-muted/30 px-4 py-2 font-mono text-xs text-footer-muted">
          {label}
        </figcaption>
      ) : null}
      <pre className="overflow-x-auto p-4 font-mono text-sm leading-relaxed">
        <code>{code}</code>
      </pre>
    </figure>
  );
}
