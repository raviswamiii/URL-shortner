/**
 * QR codes for short links, made in the browser (ADR-019). Pure functions only: the canvas and
 * download helpers live in qrImage.ts. No "@/" imports, so `npm test` runs this file in Node.
 *
 * The symbol (`QrMatrix`) is encoded once; how it looks (`QrStyle`) is applied when it is drawn.
 * A later customization option (colours, margin, error correction) only changes the style.
 */
import { encode } from "uqr";

/** L, M, Q and H recover about 7%, 15%, 25% and 30% of a damaged code. */
export type QrErrorCorrection = "L" | "M" | "Q" | "H";

export interface QrStyle {
  /** Colour of the dark modules. */
  foreground: string;
  /** Colour of the light modules and the quiet zone. */
  background: string;
  /** Light border around the symbol, in modules. The QR standard asks for at least 4. */
  quietZone: number;
  errorCorrection: QrErrorCorrection;
}

/** Black on white with the standard border: what phone cameras read most reliably. */
export const DEFAULT_QR_STYLE: Readonly<QrStyle> = {
  foreground: "#000000",
  background: "#ffffff",
  quietZone: 4,
  errorCorrection: "M",
};

/** PNG downloads are at most this many pixels wide: sharp for print and slides. */
export const QR_PNG_MAX_SIZE = 1024;

/** An encoded QR symbol, without its quiet zone. `modules[y][x]` is true for a dark module. */
export interface QrMatrix {
  /** Exactly the text that was encoded. */
  text: string;
  /** 1–40; the symbol is 17 + 4 × version modules wide. */
  version: number;
  errorCorrection: QrErrorCorrection;
  size: number;
  modules: readonly (readonly boolean[])[];
}

/** A horizontal run of dark modules, in symbol coordinates (quiet zone not included). */
export interface QrRun {
  x: number;
  y: number;
  length: number;
}

export class QrEncodeError extends Error {}

/**
 * Encodes `text` exactly as given: pass the link's `short_url` from the backend, never a URL
 * rebuilt in the browser. The smallest version that fits is used, with exactly the requested
 * error correction (no automatic boost), so the result is predictable.
 */
export function createQrMatrix(
  text: string,
  errorCorrection: QrErrorCorrection = DEFAULT_QR_STYLE.errorCorrection,
): QrMatrix {
  if (!text) throw new QrEncodeError("There is no link to put in a QR code.");
  let result: ReturnType<typeof encode>;
  try {
    result = encode(text, { ecc: errorCorrection, border: 0, boostEcc: false });
  } catch {
    throw new QrEncodeError("This link is too long for a QR code.");
  }
  return { text, version: result.version, errorCorrection, size: result.size, modules: result.data };
}

/** Width and height of the drawn code in modules: the symbol plus the quiet zone on each side. */
export function qrSideModules(matrix: QrMatrix, style: Pick<QrStyle, "quietZone">): number {
  return matrix.size + 2 * style.quietZone;
}

/** The dark modules as horizontal runs, so drawing needs one shape per run instead of per module. */
export function qrDarkRuns(matrix: QrMatrix): QrRun[] {
  const runs: QrRun[] = [];
  matrix.modules.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x += 1;
        continue;
      }
      const start = x;
      while (x < row.length && row[x]) x += 1;
      runs.push({ x: start, y, length: x - start });
    }
  });
  return runs;
}

/** SVG path data for the dark modules, in module units, shifted by the quiet zone. */
export function qrPathData(matrix: QrMatrix, style: Pick<QrStyle, "quietZone">): string {
  const offset = style.quietZone;
  return qrDarkRuns(matrix)
    .map(({ x, y, length }) => `M${x + offset} ${y + offset}h${length}v1h-${length}z`)
    .join("");
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** A standalone SVG file of the code: vector, so it prints sharp at any size. */
export function qrSvg(matrix: QrMatrix, style: QrStyle = DEFAULT_QR_STYLE, sizePx = QR_PNG_MAX_SIZE): string {
  const side = qrSideModules(matrix, style);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges">`,
    `<title>${escapeXml(`QR code for ${matrix.text}`)}</title>`,
    `<rect width="${side}" height="${side}" fill="${escapeXml(style.background)}"/>`,
    `<path fill="${escapeXml(style.foreground)}" d="${qrPathData(matrix, style)}"/>`,
    "</svg>",
    "",
  ].join("\n");
}

/**
 * Whole pixels per module for a PNG at most `maxSize` wide. Whole pixels keep every module the
 * same size with hard edges, which scanners read best.
 */
export function qrPixelsPerModule(
  matrix: QrMatrix,
  style: Pick<QrStyle, "quietZone">,
  maxSize = QR_PNG_MAX_SIZE,
): number {
  return Math.max(1, Math.floor(maxSize / qrSideModules(matrix, style)));
}

/** File name from the link, such as go.example.com-launch-qr.png. Only used for naming. */
export function qrFileName(shortUrl: string, extension: "png" | "svg"): string {
  let base = "";
  try {
    const url = new URL(shortUrl);
    base = `${url.hostname}-${url.pathname}`;
  } catch {
    base = "";
  }
  const safe = base
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 120)
    .replace(/[-.]+$/g, "");
  return `${safe || "short-link"}-qr.${extension}`;
}
