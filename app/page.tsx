import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { AnnouncementBar } from "@/components/announcement-bar";
import Navbar from "@/components/navbar";
import Hero from "@/components/hero";
import FeaturedListings from "@/components/featured-listings";
import Footer from "@/components/footer";

export default function HomePage() {
  return (
    <div className="public-site w-site">
      <AnnouncementBar />
      <Navbar />
      <main>
        <Hero />
        <FeaturedListings />
        <nav className="getaway-home-links" aria-label="More rentals">
          <Link href="/search">Browse all homes <ArrowUpRight aria-hidden size={16} /></Link>
          <Link href="/list-your-property">List your property <ArrowUpRight aria-hidden size={16} /></Link>
        </nav>
      </main>
      <Footer />
    </div>
  );
}
