import type { Metadata } from "next";
import { DM_Mono, DM_Sans, Outfit } from "next/font/google";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { SiteChrome } from "@/components/layout/SiteChrome";
import { SmoothScroll } from "@/components/layout/SmoothScroll";
import { DEFAULT_THEME, themeInitScript } from "@/components/theme/theme";
import { siteConfig } from "@/config/site";
import "./globals.css";

const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"] });
const dmMono = DM_Mono({ variable: "--font-dm-mono", subsets: ["latin"], weight: ["400", "500"] });

const homeTitle = `${siteConfig.name}: short links with built-in analytics`;

/**
 * Site-wide defaults. Pages override them through `createPageMetadata` (src/lib/metadata.ts).
 * The social preview image comes from `opengraph-image.tsx` in this folder.
 */
export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: homeTitle,
    // Child pages that set their own title get the site name appended, e.g. "Plans | SHRTO9".
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    locale: "en_US",
    url: "/",
    title: homeTitle,
    description: siteConfig.description,
  },
  twitter: {
    card: "summary_large_image",
    title: homeTitle,
    description: siteConfig.description,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script may change the class and color-scheme before hydration, so mismatches here are expected.
    <html
      lang="en"
      className={`${outfit.variable} ${dmSans.variable} ${dmMono.variable} ${DEFAULT_THEME}`}
      style={{ colorScheme: DEFAULT_THEME }}
      // Tells Next.js the page uses CSS smooth scrolling, so it switches it off while changing
      // pages. Without it, a new page slowly scrolls up from the old position and stops short.
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only rounded-xl border-2 border-line bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70]"
        >
          Skip to content
        </a>
        <AuthProvider>
          {/* The dashboard has its own sidebar and top bar, so it skips the site navbar and footer. */}
          <SiteChrome>
            <Navbar />
          </SiteChrome>
          {/* Flex column so a short page (log in, sign up) can grow to fill the space above the footer. */}
          <main id="main" className="flex flex-1 flex-col">
            {children}
          </main>
          <SiteChrome>
            <Footer />
          </SiteChrome>
        </AuthProvider>
        <SmoothScroll />
      </body>
    </html>
  );
}
