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
import { TouchFeedback } from "@/components/touch-feedback";
import { Skiper106 } from "@/components/v1/skiper106";
import { SquiCircleFilter } from "@/components/v1/skiper63";
import "./getaway.css";
import "@/components/v1/skiper87.css";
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
        <div className="getaway-surfaces">
          <div className="getaway-filter-bank" aria-hidden="true">
            <SquiCircleFilter blurValue={10} colorMatrixValue={20} alphaValue={-7} />
            {/* A shared clip keeps scrollable photos sharp in iOS WebKit. */}
            <svg width="0" height="0" focusable="false">
              <defs>
                <clipPath id="getaway-photo-corners" clipPathUnits="objectBoundingBox">
                  <path d="M.14 0 H.86 C.965 0 1 .035 1 .14 V.86 C1 .965 .965 1 .86 1 H.14 C.035 1 0 .965 0 .86 V.14 C0 .035 .035 0 .14 0 Z" />
                </clipPath>
              </defs>
            </svg>
          </div>
          <TouchFeedback />
          <Skiper106 />
          <ConvexClientProvider>
            <PublicAuthProvider>{children}<MobileTabs /></PublicAuthProvider>
            <Toaster position="bottom-right" richColors />
          </ConvexClientProvider>
        </div>
      </body>
    </html>
  );
}
