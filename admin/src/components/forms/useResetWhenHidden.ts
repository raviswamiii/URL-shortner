// Copied from frontend/src/components/forms/useResetWhenHidden.ts. Keep the two copies in sync (ADR-014).
"use client";

import { useEffect, useRef } from "react";

/**
 * Next keeps a left page's state for the way back (Cache Components), including what was typed
 * into uncontrolled inputs. Put the returned ref on a form that takes a password: when its page
 * is hidden (or the form unmounts) the form is reset, so a typed password doesn't stay in a page
 * that can be shown again, for example on a shared computer after logging out.
 */
export function useResetWhenHidden() {
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const form = formRef.current;
    return () => form?.reset();
  }, []);
  return formRef;
}
