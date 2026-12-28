import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";
import "@/components/ui-system/generated-tokens-v2.css";
import "@/components/ui-system/styles.css";
import "@/components/ui-system/public.css";
import "@/components/public-experience/experience.css";
import "@/components/ui-system/motion.css";
import { PublicAuthProvider } from "@/components/public-experience/auth-context";
import { ConvexClientProvider } from "./providers";
import MobileTabs from "@/components/mobile-tabs";
import "./getaway.css";
import { SiteJsonLd } from "@/components/seo/site-json-ld";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export const metadata: Metadata = {
  title: {
    default: "Getaway | Monthly Furnished Rentals",
    template: "%s | Getaway",
  },
  description:
    "Search furnished monthly rentals by location, dates, budget and amenities. Contact owners and manage your stay requests.",
  keywords: [
    "furnished rentals",
    "monthly rentals",
    "travel nurse housing",
    "corporate housing",
    "furnished apartments",
  ],
  openGraph: {
    siteName: "Getaway",
    title: "Getaway | Monthly Furnished Rentals",
    description:
      "Search furnished monthly rentals by location, dates, budget and amenities. Contact owners and manage your stay requests.",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Getaway | Monthly Furnished Rentals",
    description:
      "Search furnished monthly rentals by location, dates, budget and amenities. Contact owners and manage your stay requests.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="furnish-ui">
        {process.env.NEXT_PUBLIC_GLOBE_PREVIEW === "1" && (
          <style>{"vercel-live-feedback{display:none!important;visibility:hidden!important;pointer-events:none!important}"}</style>
        )}
        <SiteJsonLd />
        <ConvexClientProvider>
          <PublicAuthProvider>{children}<MobileTabs /></PublicAuthProvider>
          <Toaster position="bottom-right" richColors />
        </ConvexClientProvider>
      </body>
    </html>
  );
}
