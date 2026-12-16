"use client";

import { useEffect, useRef, useState } from "react";

const COPIED_MS = 2000;

/** Copies text to the clipboard; `copied` stays true for two seconds after a successful copy. */
export function useCopyText(): { copied: boolean; copy: (text: string) => Promise<void> } {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      // Clipboard access can be blocked; the link stays visible and selectable.
      setCopied(false);
    }
  }

  return { copied, copy };
}
