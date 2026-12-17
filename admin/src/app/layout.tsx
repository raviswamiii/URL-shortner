import type { Metadata } from "next";
import { DM_Mono, DM_Sans, Outfit } from "next/font/google";
import type { ReactNode } from "react";
import { AdminAuthProvider } from "@/components/auth/AdminAuthProvider";
import { DEFAULT_THEME, themeInitScript } from "@/components/theme/theme";
import { siteConfig } from "@/config/site";
import "./globals.css";

const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"] });
const dmMono = DM_Mono({ variable: "--font-dm-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: siteConfig.productName,
    template: `%s | ${siteConfig.productName}`,
  },
  description: "Administration panel for SHRTO9.",
  applicationName: siteConfig.productName,
  // The panel is private: next.config.ts also sends X-Robots-Tag on every response.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The theme script may change the class and color-scheme before hydration, so mismatches here are expected.
    <html
      lang="en"
      className={`${outfit.variable} ${dmSans.variable} ${dmMono.variable} ${DEFAULT_THEME}`}
      style={{ colorScheme: DEFAULT_THEME }}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only rounded-xl border-2 border-line bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70]"
        >
          Skip to content
        </a>
        <AdminAuthProvider>
          <main id="main">{children}</main>
        </AdminAuthProvider>
      </body>
    </html>
  );
}
