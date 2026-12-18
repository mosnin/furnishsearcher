import type { Metadata } from "next";
import Link from "next/link";
import { PublicFrame } from "@/components/public-page";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <PublicFrame>
      <main className="w-status-page">
        <small>404</small>
        <h1>We could not find that page</h1>
        <p>The link may be out of date, or the page may have moved.</p>
        <div className="w-status-actions">
          <Link className="w-black-button" href="/search">
            Browse rentals
          </Link>
          <Link className="w-outline-button" href="/">
            Go to the homepage
          </Link>
        </div>
      </main>
    </PublicFrame>
  );
}
