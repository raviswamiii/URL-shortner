import { DEFAULT_QR_STYLE, qrPathData, qrSideModules, type QrMatrix, type QrStyle } from "@/lib/qr";

type QrCodeImageProps = {
  matrix: QrMatrix;
  style?: QrStyle;
  className?: string;
};

/** The code as inline SVG, drawn from the same path data as the SVG download. */
export function QrCodeImage({ matrix, style = DEFAULT_QR_STYLE, className }: QrCodeImageProps) {
  const side = qrSideModules(matrix, style);
  return (
    <svg
      role="img"
      aria-label={`QR code for ${matrix.text}`}
      viewBox={`0 0 ${side} ${side}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={side} height={side} fill={style.background} />
      <path fill={style.foreground} d={qrPathData(matrix, style)} />
    </svg>
  );
}
