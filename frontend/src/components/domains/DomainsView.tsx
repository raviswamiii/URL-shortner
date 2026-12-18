"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { GlobeIcon } from "@/components/ui/icons";
import { cardClass } from "@/components/ui/styles";
import { isSessionExpired } from "@/lib/api";
import { listDomains, type BrandedDomain, type DomainList } from "@/lib/domains";
import { AddDomainForm } from "./AddDomainForm";
import { DomainCard } from "./DomainCard";
import { DomainsEmpty, DomainsLoadError, DomainsSkeleton } from "./DomainStates";
import { RemoveDomainDialog } from "./RemoveDomainDialog";

type Loaded = { attempt: number; list: DomainList | null; error: string | null };

/** Domains page: add a domain, follow its DNS steps, check it, and remove it. */
export function DomainsView() {
  const { handleSessionExpired } = useDashboard();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [removing, setRemoving] = useState<BrandedDomain | null>(null);
  // The removed domain's card (and the button that opened the dialog) is gone, so focus moves to
  // the list heading, or to the add form's heading once the list is empty.
  const [removedCount, setRemovedCount] = useState(0);
  const listHeadingRef = useRef<HTMLHeadingElement>(null);
  const addHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let active = true;
    listDomains()
      .then((list) => {
        if (active) setLoaded({ attempt, list, error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isSessionExpired(error)) {
          handleSessionExpired();
          return;
        }
        const message = error instanceof Error ? error.message : "Couldn't load your domains right now.";
        setLoaded({ attempt, list: null, error: message });
      });
    return () => {
      active = false;
    };
  }, [attempt, handleSessionExpired]);

  useEffect(() => {
    if (removedCount === 0) return;
    (listHeadingRef.current ?? addHeadingRef.current)?.focus();
  }, [removedCount]);

  const updateItems = useCallback((change: (items: BrandedDomain[]) => BrandedDomain[]) => {
    setLoaded((current) =>
      current?.list ? { ...current, list: { ...current.list, items: change(current.list.items) } } : current,
    );
  }, []);

  const loading = loaded?.attempt !== attempt;
  const list = loading ? null : (loaded?.list ?? null);
  const atLimit = list !== null && list.items.length >= list.limit;

  return (
    <div className="max-w-4xl space-y-6">
      <section aria-labelledby="add-domain-heading" className={`${cardClass} p-5 shadow-hard sm:p-6`}>
        <div className="mb-4 flex items-center gap-3">
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl border-2 border-line bg-lavender">
            <GlobeIcon width={18} height={18} />
          </span>
          <h2
            id="add-domain-heading"
            ref={addHeadingRef}
            tabIndex={-1}
            className="scroll-mt-24 font-display text-xl font-bold outline-none"
          >
            Add a domain
          </h2>
        </div>
        <p className="mb-5 text-sm leading-relaxed text-muted">
          Publish short links on a domain you own, such as go.yourbrand.com. Add it here, create the two DNS records we
          show you, then check it. New links can use it as soon as it&apos;s verified.
        </p>
        <AddDomainForm
          disabled={atLimit}
          disabledReason={
            atLimit && list ? `You've added ${list.limit} domains, the most for now. Remove one to add another.` : null
          }
          onAdded={(domain) => updateItems((items) => [domain, ...items])}
          onSessionExpired={handleSessionExpired}
        />
      </section>

      {loading ? <DomainsSkeleton /> : null}
      {!loading && loaded?.error ? (
        <DomainsLoadError message={loaded.error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : null}
      {list && list.items.length === 0 ? <DomainsEmpty /> : null}
      {list && list.items.length > 0 ? (
        <section aria-labelledby="your-domains-heading" className="space-y-4">
          <h2
            id="your-domains-heading"
            ref={listHeadingRef}
            tabIndex={-1}
            className="scroll-mt-24 font-display text-lg font-bold outline-none"
          >
            Your domains{" "}
            <span className="text-sm font-medium text-muted tabular-nums">
              ({list.items.length} of {list.limit})
            </span>
          </h2>
          <ul className="space-y-4">
            {list.items.map((domain) => (
              <li key={domain.id}>
                <DomainCard
                  domain={domain}
                  onChange={(updated) =>
                    updateItems((items) => items.map((item) => (item.id === updated.id ? updated : item)))
                  }
                  onRemove={setRemoving}
                  onSessionExpired={handleSessionExpired}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <RemoveDomainDialog
        domain={removing}
        onClose={() => setRemoving(null)}
        onRemoved={(domain) => {
          setRemoving(null);
          updateItems((items) => items.filter((item) => item.id !== domain.id));
          setRemovedCount((count) => count + 1);
        }}
        onSessionExpired={handleSessionExpired}
      />
    </div>
  );
}
