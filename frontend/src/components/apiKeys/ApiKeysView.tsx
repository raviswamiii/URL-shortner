"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { KeyIcon } from "@/components/ui/icons";
import { cardClass } from "@/components/ui/styles";
import { isSessionExpired } from "@/lib/api";
import { listApiKeys, type ApiKey, type ApiKeyList, type CreatedApiKey } from "@/lib/apiKeys";
import { ApiKeyCard } from "./ApiKeyCard";
import { ApiKeysEmpty, ApiKeysLoadError, ApiKeysSkeleton } from "./ApiKeyStates";
import { CreateApiKeyForm } from "./CreateApiKeyForm";
import { NewApiKeyDialog } from "./NewApiKeyDialog";
import { RevokeApiKeyDialog } from "./RevokeApiKeyDialog";

type Loaded = { attempt: number; list: ApiKeyList | null; error: string | null };

/** API keys page: create a key (shown once), see the keys, and revoke them. */
export function ApiKeysView() {
  const { handleSessionExpired } = useDashboard();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // The new key's only copy in the browser; dropped when its dialog closes.
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  // The revoked key's card (and the button that opened the dialog) is gone, so focus moves to
  // the list heading, or to the create form's heading once the list is empty.
  const [revokedCount, setRevokedCount] = useState(0);
  const listHeadingRef = useRef<HTMLHeadingElement>(null);
  const createHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let active = true;
    listApiKeys()
      .then((list) => {
        if (active) setLoaded({ attempt, list, error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isSessionExpired(error)) {
          handleSessionExpired();
          return;
        }
        const message = error instanceof Error ? error.message : "Couldn't load your API keys right now.";
        setLoaded({ attempt, list: null, error: message });
      });
    return () => {
      active = false;
    };
  }, [attempt, handleSessionExpired]);

  useEffect(() => {
    if (revokedCount === 0) return;
    (listHeadingRef.current ?? createHeadingRef.current)?.focus();
  }, [revokedCount]);

  const updateItems = useCallback((change: (items: ApiKey[]) => ApiKey[]) => {
    setLoaded((current) =>
      current?.list ? { ...current, list: { ...current.list, items: change(current.list.items) } } : current,
    );
  }, []);

  const loading = loaded?.attempt !== attempt;
  const list = loading ? null : (loaded?.list ?? null);
  const atLimit = list !== null && list.items.length >= list.limit;

  return (
    <div className="max-w-4xl space-y-6">
      <section aria-labelledby="create-api-key-heading" className={`${cardClass} p-5 shadow-hard sm:p-6`}>
        <div className="mb-4 flex items-center gap-3">
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl border-2 border-line bg-lavender">
            <KeyIcon width={18} height={18} />
          </span>
          <h2
            id="create-api-key-heading"
            ref={createHeadingRef}
            tabIndex={-1}
            className="scroll-mt-24 font-display text-xl font-bold outline-none"
          >
            Create an API key
          </h2>
        </div>
        <p className="mb-5 text-sm leading-relaxed text-muted">
          Keys let your own scripts and apps use the{" "}
          <Link href="/api-docs" className="font-semibold text-foreground underline underline-offset-2">
            API
          </Link>{" "}
          as you. A read-only key can&apos;t change anything. Keys keep working after a password change until you
          revoke them.
        </p>
        <CreateApiKeyForm
          disabled={atLimit}
          disabledReason={
            atLimit && list ? `You have ${list.limit} keys, the most for now. Revoke one to create another.` : null
          }
          onCreated={(next) => {
            updateItems((items) => [next.api_key, ...items]);
            setCreated(next);
          }}
          onSessionExpired={handleSessionExpired}
        />
      </section>

      {loading ? <ApiKeysSkeleton /> : null}
      {!loading && loaded?.error ? (
        <ApiKeysLoadError message={loaded.error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : null}
      {list && list.items.length === 0 ? <ApiKeysEmpty /> : null}
      {list && list.items.length > 0 ? (
        <section aria-labelledby="your-api-keys-heading" className="space-y-4">
          <h2
            id="your-api-keys-heading"
            ref={listHeadingRef}
            tabIndex={-1}
            className="scroll-mt-24 font-display text-lg font-bold outline-none"
          >
            Your API keys{" "}
            <span className="text-sm font-medium text-muted tabular-nums">
              ({list.items.length} of {list.limit})
            </span>
          </h2>
          <ul className="space-y-4">
            {list.items.map((apiKey) => (
              <li key={apiKey.id}>
                <ApiKeyCard apiKey={apiKey} onRevoke={setRevoking} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <NewApiKeyDialog created={created} onClose={() => setCreated(null)} />
      <RevokeApiKeyDialog
        apiKey={revoking}
        onClose={() => setRevoking(null)}
        onRevoked={(apiKey) => {
          setRevoking(null);
          updateItems((items) => items.filter((item) => item.id !== apiKey.id));
          setRevokedCount((count) => count + 1);
        }}
        onSessionExpired={handleSessionExpired}
      />
    </div>
  );
}
