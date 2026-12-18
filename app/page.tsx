import type { Metadata } from "next";
import { SiteShell } from "@/components/site-shell";
import Hero from "@/components/hero";
import StatsBar from "@/components/stats-bar";
import { VibeTiles } from "@/components/home/vibe-tiles";
import FeaturedListings from "@/components/featured-listings";
import TopCities from "@/components/top-cities";
import HowItWorks from "@/components/how-it-works";
import TrustSection from "@/components/trust-section";
import { WaitlistCta } from "@/components/home/waitlist-cta";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return (
    <SiteShell>
      <Hero />
      <StatsBar />
      <VibeTiles />
      <FeaturedListings />
      <TopCities />
      <HowItWorks />
      <TrustSection />
      <WaitlistCta />
    </SiteShell>
  );
}
