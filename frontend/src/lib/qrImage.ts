import { qrDarkRuns, qrPixelsPerModule, qrSideModules, QR_PNG_MAX_SIZE, type QrMatrix, type QrStyle } from "./qr";

/** How long a download's object URL is kept before it is released. */
const OBJECT_URL_LIFETIME_MS = 10_000;

/** Draws the code on a temporary canvas and returns it as a PNG. The canvas is released afterwards. */
export async function qrPngBlob(matrix: QrMatrix, style: QrStyle, maxSize = QR_PNG_MAX_SIZE): Promise<Blob> {
  const scale = qrPixelsPerModule(matrix, style, maxSize);
  const side = qrSideModules(matrix, style) * scale;
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  try {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser can't draw images.");
    context.fillStyle = style.background;
    context.fillRect(0, 0, side, side);
    context.fillStyle = style.foreground;
    for (const { x, y, length } of qrDarkRuns(matrix)) {
      context.fillRect((x + style.quietZone) * scale, (y + style.quietZone) * scale, length * scale, scale);
    }
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't create the image."))), "image/png");
    });
  } finally {
    // Free the pixel buffer now instead of waiting for garbage collection.
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Saves a blob as a file. The object URL is released shortly after the click: right away would
 * cancel the download in some browsers.
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), OBJECT_URL_LIFETIME_MS);
  }
}
