"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ShortenForm } from "@/components/home/ShortenForm";
import { BreakableUrl } from "@/components/ui/BreakableUrl";
import { StatusPill } from "@/components/ui/StatusPill";
import { CheckIcon, CopyIcon } from "@/components/ui/icons";
import { buttonClass, cardClass, containerClass, sectionBottomClass } from "@/components/ui/styles";
import { loginHref } from "@/config/navigation";
import { ApiError } from "@/lib/api";
import { listMyLinks, type ShortenedLink } from "@/lib/links";

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Authenticated dashboard showing the user's saved short links and link creation form. */
export function DashboardClient() {
  const router = useRouter();
  const { user, isLoading: authLoading, expireSession, logout } = useAuth();
  const [links, setLinks] = useState<ShortenedLink[]>([]);
  const [linksLoading, setLinksLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleSessionExpired = useCallback(() => {
    expireSession();
    router.replace(loginHref);
  }, [expireSession, router]);

  const handleLinksError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        handleSessionExpired();
        return;
      }
      setLoadError(
        error instanceof Error ? error.message : "Couldn't load your saved links right now.",
      );
    },
    [handleSessionExpired],
  );

  const retryLoadLinks = useCallback(async () => {
    setLinksLoading(true);
    setLoadError(null);
    try {
      const items = await listMyLinks();
      setLinks(items);
    } catch (error) {
      handleLinksError(error);
    } finally {
      setLinksLoading(false);
    }
  }, [handleLinksError]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(loginHref);
      return;
    }

    let active = true;
    listMyLinks()
      .then((items) => {
        if (!active) return;
        setLinks(items);
        setLoadError(null);
      })
      .catch((error) => {
        if (!active) return;
        handleLinksError(error);
      })
      .finally(() => {
        if (active) setLinksLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authLoading, user, router, handleLinksError]);

  async function handleCopy(link: ShortenedLink) {
    try {
      await navigator.clipboard.writeText(link.short_url);
      setCopiedId(link.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  }

  async function handleLogout() {
    await logout();
    router.push(loginHref);
  }

  if (authLoading || !user) {
    return (
      <section className={`${containerClass} ${sectionBottomClass} pt-2`}>
        <div className={`${cardClass} p-6 shadow-hard sm:p-8`}>
          <p className="text-sm text-muted">
            {authLoading ? "Checking your session..." : "Redirecting to log in..."}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className={`${containerClass} ${sectionBottomClass} space-y-8 pt-2`}>
      <div className={`${cardClass} flex flex-col gap-4 p-5 shadow-hard sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Signed in as</p>
          <p className="mt-0.5 font-display text-lg font-bold text-foreground wrap-anywhere">
            {user.name}
          </p>
          <p className="text-sm text-muted wrap-anywhere">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className={`${buttonClass("secondary", "sm")} self-start sm:self-auto`}
        >
          Log out
        </button>
      </div>

      <div className={`${cardClass} p-5 shadow-hard sm:p-8`}>
        <h2 className="mb-4 font-display text-xl font-bold">Create a short link</h2>
        <div className="max-w-2xl">
          <ShortenForm
            requireAccount
            onSessionExpired={handleSessionExpired}
            onCreated={(created) => setLinks((current) => [created, ...current])}
          />
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold">Saved links</h2>
          <StatusPill tone="neutral">{links.length} total</StatusPill>
        </div>

        {linksLoading ? (
          <div className={`${cardClass} p-6 shadow-hard-sm`}>
            <p className="text-sm text-muted">Loading your saved links...</p>
          </div>
        ) : loadError ? (
          <div className={`${cardClass} flex flex-col gap-3 p-6 shadow-hard-sm sm:flex-row sm:items-center sm:justify-between`}>
            <p role="status" className="text-sm text-foreground">
              {loadError}
            </p>
            <button type="button" onClick={() => void retryLoadLinks()} className={buttonClass("secondary", "sm")}>
              Try again
            </button>
          </div>
        ) : links.length === 0 ? (
          <div className={`${cardClass} p-6 shadow-hard-sm`}>
            <p className="text-sm text-muted">
              No saved links yet. Create one above and it will appear here.
            </p>
          </div>
        ) : (
          <ul className="grid gap-4">
            {links.map((link) => {
              const isCopied = copiedId === link.id;
              return (
                <li
                  key={link.id}
                  className={`${cardClass} flex flex-col gap-4 p-5 shadow-hard-sm sm:flex-row sm:items-center sm:justify-between`}
                >
                  <div className="min-w-0 space-y-1">
                    <a
                      href={link.short_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block font-mono text-base font-semibold text-foreground underline decoration-accent decoration-2 underline-offset-4 wrap-anywhere"
                    >
                      <BreakableUrl text={link.short_url} />
                    </a>
                    <p className="font-mono text-xs text-muted wrap-anywhere">{link.url}</p>
                    <p className="text-xs text-muted">Created {formatDate(link.created_at)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(link)}
                    className={`${buttonClass("secondary", "sm")} shrink-0 self-start sm:self-auto`}
                  >
                    {isCopied ? <CheckIcon width={16} height={16} /> : <CopyIcon width={16} height={16} />}
                    {isCopied ? "Copied" : "Copy link"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
