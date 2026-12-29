import type { Metadata } from "next";
import { siteUrl } from "@/lib/seo/site";
import { siteOpenGraph } from "@/lib/seo/social";
import Link from "next/link";
import { ArrowUpRight } from "@/components/icons";
import { AnnouncementBar } from "@/components/announcement-bar";
import Navbar from "@/components/navbar";
import Hero from "@/components/hero";
import FeaturedListings from "@/components/featured-listings";
import Footer from "@/components/footer";

export const metadata: Metadata = {
  alternates: { canonical: siteUrl() },
  openGraph: { ...siteOpenGraph, url: siteUrl() },
};

export default function HomePage() {
  return (
    <div className="public-site w-site">
      <AnnouncementBar />
      <Navbar />
      <main>
        <Hero />
        <FeaturedListings />
        <nav className="getaway-home-links" aria-label="More rentals">
          <Link prefetch={false} href="/search">Browse all homes <ArrowUpRight aria-hidden size={16} /></Link>
          <Link prefetch={false} href="/list-your-property">List your property <ArrowUpRight aria-hidden size={16} /></Link>
        </nav>
      </main>
      <Footer />
    </div>
  );
}
