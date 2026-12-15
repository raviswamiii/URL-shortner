"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { SettingsIcon } from "@/components/ui/icons";

/** Settings popover in the navbar. Currently holds the appearance (theme) setting. */
export function SettingsMenu() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Settings"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((isOpen) => !isOpen)}
        className="inline-flex size-10 items-center justify-center rounded-xl border-2 border-line bg-surface text-foreground shadow-hard-sm transition-[transform,box-shadow] hover:-translate-x-px hover:-translate-y-px hover:shadow-hard active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
      >
        <SettingsIcon />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Settings"
          className="absolute right-0 top-full z-50 mt-3 w-72 rounded-2xl border-2 border-line bg-surface p-4 shadow-hard"
        >
          <p className="font-display text-base font-bold">Settings</p>
          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">
              Appearance
            </p>
            <ThemeToggle />
          </div>
        </div>
      )}
    </div>
  );
}
