"use client";

import { useRef, useState, type ReactNode } from "react";
import type { LinkStatus } from "@/lib/links";
import { QrCodeDialog } from "./QrCodeDialog";

type QrCodeButtonProps = {
  /** The link's `short_url` exactly as the backend returned it. */
  shortUrl: string;
  status?: LinkStatus;
  /** Accessible name, such as "QR code for spring-sale". */
  label: string;
  /** Tooltip for icon-only buttons. */
  title?: string;
  className: string;
  children: ReactNode;
};

/**
 * Opens a link's QR code. Each place styles the button its own way; the dialog is the same
 * everywhere and only exists while open.
 */
export function QrCodeButton({ shortUrl, status, label, title, className, children }: QrCodeButtonProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function handleClose() {
    setOpen(false);
    // The dialog unmounts instead of closing, so focus is put back by hand.
    buttonRef.current?.focus();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        aria-haspopup="dialog"
        title={title}
        className={className}
      >
        {children}
      </button>
      {open ? <QrCodeDialog shortUrl={shortUrl} status={status} onClose={handleClose} /> : null}
    </>
  );
}
