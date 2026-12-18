import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = { title: "Component gallery", robots: { index: false, follow: false } };

const AREAS = [
  { slug: "discovery", title: "Discovery", body: "Search, listing cards, map, listing detail, booking request." },
  { slug: "messaging", title: "Messaging", body: "Inbox, threads, composer, notifications." },
  { slug: "dashboards", title: "Dashboards", body: "Guest and host dashboards, trips, reservations, listings." },
  { slug: "admin", title: "Admin", body: "Moderation, users, reports, bookings, audit log." },
  { slug: "marketing", title: "Marketing", body: "Marketing and legal pages, waitlist, list your property." },
  { slug: "shell", title: "Shell", body: "Navbar, footer, homepage sections, host profile, cities, auth." },
];

/** Index of fixture-driven galleries. Hidden in production unless NEXT_PUBLIC_ENABLE_GALLERY=1. */
export default function GalleryIndex() {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ENABLE_GALLERY !== "1") notFound();
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <p className="text-sm font-semibold text-muted-foreground">Development</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">Component gallery</h1>
      <p className="mt-2 text-muted-foreground">Presentational components rendered with fixture data. No backend calls.</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {AREAS.map((a) => (
          <li key={a.slug}>
            <Link
              href={`/dev/gallery/${a.slug}`}
              className="lift press group flex h-full items-start justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>
                <span className="block font-semibold text-foreground">{a.title}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{a.body}</span>
              </span>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
