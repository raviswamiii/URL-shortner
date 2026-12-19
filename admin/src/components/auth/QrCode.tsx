import { encode } from "uqr";

/** Light modules around the code, as the QR specification asks (4 modules). */
const QUIET_ZONE = 4;

/**
 * A QR code drawn in the browser from `value` (the 2FA `otpauth://` address), so the key never
 * leaves the page. Always dark on white: scanners need the contrast, whatever the theme.
 */
export function QrCode({ value, label, size = 208 }: { value: string; label: string; size?: number }) {
  const { data } = encode(value, { ecc: "M", border: 0 });
  const path = data
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");
  const extent = data.length + QUIET_ZONE * 2;
  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${extent} ${extent}`}
      shapeRendering="crispEdges"
      className="rounded-xl border-2 border-line"
    >
      <rect x={-QUIET_ZONE} y={-QUIET_ZONE} width={extent} height={extent} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}
