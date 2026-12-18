import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";
import { ConvexClientProvider } from "./providers";
import { SITE } from "@/lib/site";
import { CookieConsent } from "@/components/cookie-consent";

// Brand mark as an inline SVG (navy rounded square with a house glyph), so the
// favicon needs no file in public/ and follows the primary token's value.
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0f2044"/><path d="M9 15.5 16 9.5l7 6V23a1 1 0 0 1-1 1h-4v-5h-4v5h-4a1 1 0 0 1-1-1z" fill="#fff"/></svg>`;
const ICON_URL = `data:image/svg+xml,${encodeURIComponent(ICON_SVG)}`;

const defaultTitle = `${SITE.name}: ${SITE.tagline}`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  applicationName: SITE.name,
  title: {
    default: defaultTitle,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  keywords: [
    "furnished rentals",
    "monthly rentals",
    "mid-term rentals",
    "travel nurse housing",
    "corporate housing",
    "furnished apartments",
  ],
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: SITE.name,
    url: SITE.url,
    title: defaultTitle,
    description: SITE.description,
  },
  twitter: {
    card: "summary_large_image",
    title: defaultTitle,
    description: SITE.description,
  },
  icons: {
    icon: [{ url: ICON_URL, type: "image/svg+xml" }],
    apple: [{ url: ICON_URL, type: "image/svg+xml" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0f2044",
  width: "device-width",
  initialScale: 1,
};

const jsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE.name,
    legalName: SITE.legalEntity,
    url: SITE.url,
    email: SITE.emails.support,
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE.name,
    url: SITE.url,
    description: SITE.description,
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${SITE.url}/search?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Skip to content
        </a>
        <script
          type="application/ld+json"
          // JSON-LD is static, built from SITE; escape "<" so it cannot close the tag.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
        <ConvexClientProvider>
          {children}
          <Toaster
            position="bottom-right"
            richColors
            closeButton
            toastOptions={{
              classNames: {
                toast: "rounded-xl border border-border text-sm shadow-lg",
                title: "font-semibold",
                description: "text-muted-foreground",
                actionButton: "bg-primary text-primary-foreground",
              },
            }}
          />
          <CookieConsent />
        </ConvexClientProvider>
      </body>
    </html>
  );
}
