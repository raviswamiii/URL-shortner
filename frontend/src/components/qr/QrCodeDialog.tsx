"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FormStatus } from "@/components/forms/fields";
import { Dialog } from "@/components/ui/Dialog";
import { DownloadIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/styles";
import type { LinkStatus } from "@/lib/links";
import { createQrMatrix, DEFAULT_QR_STYLE, qrFileName, qrSvg, QrEncodeError, type QrMatrix, type QrStyle } from "@/lib/qr";
import { downloadBlob, qrPngBlob } from "@/lib/qrImage";
import { QrCodeImage } from "./QrCodeImage";

type QrCodeDialogProps = {
  /** The link's `short_url` exactly as the backend returned it. */
  shortUrl: string;
  /** Expired and disabled links get a note: the code still opens the link's own page. */
  status?: LinkStatus;
  style?: QrStyle;
  onClose: () => void;
};

const STOPPED_NOTES: Partial<Record<LinkStatus, string>> = {
  expired: "This link has expired, so scanning the code opens the expired page until you change the expiration.",
  disabled: "A moderator disabled this link, so scanning the code opens the disabled page.",
};

type Encoded = { matrix: QrMatrix; error: null } | { matrix: null; error: string };

function encodeLink(shortUrl: string, style: QrStyle): Encoded {
  try {
    return { matrix: createQrMatrix(shortUrl, style.errorCorrection), error: null };
  } catch (error) {
    const message = error instanceof QrEncodeError ? error.message : "Couldn't make a QR code for this link.";
    return { matrix: null, error: message };
  }
}

/**
 * A link's QR code with PNG and SVG downloads. Mounted only while open: closing it drops the
 * encoded code, and the downloads release their canvas and object URL themselves.
 */
export function QrCodeDialog({ shortUrl, status, style = DEFAULT_QR_STYLE, onClose }: QrCodeDialogProps) {
  const encoded = useMemo(() => encodeLink(shortUrl, style), [shortUrl, style]);
  const [savingPng, setSavingPng] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  // A PNG can finish after the dialog closed; its result is then ignored.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  async function handlePng(matrix: QrMatrix) {
    if (savingPng) return;
    setSavingPng(true);
    setDownloadError(null);
    try {
      const blob = await qrPngBlob(matrix, style);
      if (mountedRef.current) downloadBlob(blob, qrFileName(shortUrl, "png"));
    } catch {
      if (mountedRef.current) setDownloadError("Couldn't create the PNG. Try the SVG instead.");
    } finally {
      if (mountedRef.current) setSavingPng(false);
    }
  }

  function handleSvg(matrix: QrMatrix) {
    setDownloadError(null);
    downloadBlob(new Blob([qrSvg(matrix, style)], { type: "image/svg+xml" }), qrFileName(shortUrl, "svg"));
  }

  const note = status ? STOPPED_NOTES[status] : undefined;

  return (
    <Dialog open onClose={onClose} title="QR code">
      <div className="space-y-5">
        {encoded.matrix ? (
          // Always black on white, also in dark mode: inverted codes don't scan reliably.
          <div className="mx-auto w-full max-w-64 rounded-2xl border-2 border-line bg-white p-2 shadow-hard-sm">
            <QrCodeImage matrix={encoded.matrix} style={style} className="block h-auto w-full" />
          </div>
        ) : (
          <FormStatus message={encoded.error} tone="error" />
        )}
        <p className="text-center font-mono text-sm font-semibold break-all">{shortUrl}</p>
        {note ? (
          <p className="rounded-xl border-2 border-line bg-pink/30 p-3 text-sm dark:bg-pink/15">{note}</p>
        ) : null}
        <p className="text-sm leading-relaxed text-muted">
          The code opens the short link, so it keeps working when you change where the link goes. PNG suits slides and
          documents; SVG stays sharp at any print size.
        </p>
        {encoded.matrix ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => encoded.matrix && handleSvg(encoded.matrix)}
              className={buttonClass("secondary", "sm")}
            >
              <DownloadIcon width={16} height={16} />
              Download SVG
            </button>
            <button
              type="button"
              onClick={() => encoded.matrix && void handlePng(encoded.matrix)}
              disabled={savingPng}
              className={`${buttonClass("primary", "sm")} disabled:opacity-70`}
            >
              <DownloadIcon width={16} height={16} />
              {savingPng ? "Preparing..." : "Download PNG"}
            </button>
          </div>
        ) : null}
        <FormStatus message={downloadError} tone="error" />
      </div>
    </Dialog>
  );
}
