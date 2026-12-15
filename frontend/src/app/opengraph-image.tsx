import { ImageResponse } from "next/og";
import { siteConfig } from "@/config/site";

export const alt = `${siteConfig.name}: ${siteConfig.description}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Image generation can't read CSS variables, so these mirror the light theme tokens in globals.css.
const colors = {
  lavender: "#ddd7ea",
  line: "#1f1d26",
  accent: "#c4de6f",
  muted: "#5c5869",
};

/** Social preview image shared by every page (Open Graph and Twitter cards). */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: 80,
          background: colors.lavender,
          color: colors.line,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 18,
              border: `5px solid ${colors.line}`,
              background: colors.accent,
              boxShadow: `6px 6px 0 ${colors.line}`,
            }}
          />
          <div style={{ fontSize: 56, fontWeight: 700 }}>{siteConfig.name}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", fontSize: 84, fontWeight: 700, letterSpacing: -2 }}>
            <span>Short links that&nbsp;</span>
            <span
              style={{
                padding: "0 18px",
                borderRadius: 20,
                border: `5px solid ${colors.line}`,
                background: colors.accent,
              }}
            >
              report back
            </span>
          </div>
          <div style={{ marginTop: 28, fontSize: 36, color: colors.muted }}>{siteConfig.description}</div>
        </div>
      </div>
    ),
    size,
  );
}
