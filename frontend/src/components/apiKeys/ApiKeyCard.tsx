import { TrashIcon } from "@/components/ui/icons";
import { StatusPill } from "@/components/ui/StatusPill";
import { buttonClass, cardClass } from "@/components/ui/styles";
import type { ApiKey } from "@/lib/apiKeys";
import { formatDate } from "@/lib/expiry";

function formatUseTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** One key: its name, first characters, access, dates, and "Revoke". Never the key itself. */
export function ApiKeyCard({ apiKey, onRevoke }: { apiKey: ApiKey; onRevoke: (apiKey: ApiKey) => void }) {
  const headingId = `api-key-${apiKey.id}-name`;
  return (
    <article
      aria-labelledby={headingId}
      className={`${cardClass} flex flex-col gap-4 p-5 shadow-hard sm:flex-row sm:items-center sm:justify-between sm:p-6`}
    >
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id={headingId} className="font-display text-lg font-bold wrap-anywhere">
            {apiKey.name}
          </h3>
          <StatusPill tone={apiKey.access === "full" ? "attention" : "neutral"}>
            {apiKey.access === "full" ? "Full access" : "Read only"}
          </StatusPill>
        </div>
        <p className="font-mono text-sm wrap-anywhere">
          <span className="sr-only">Key starts with </span>
          {apiKey.prefix}
          <span aria-hidden="true">…</span>
        </p>
        <p className="text-sm text-muted">
          Created {formatDate(apiKey.created_at)} ·{" "}
          {apiKey.last_used_at ? `Last used ${formatUseTime(apiKey.last_used_at)}` : "Never used"}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onRevoke(apiKey)}
        className={`${buttonClass("secondary", "sm")} shrink-0 self-start sm:self-center`}
      >
        <TrashIcon width={16} height={16} />
        Revoke
        <span className="sr-only"> {apiKey.name}</span>
      </button>
    </article>
  );
}
