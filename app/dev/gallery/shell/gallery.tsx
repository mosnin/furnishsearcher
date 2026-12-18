"use client";

import type { ReactNode } from "react";
import { NavbarView } from "@/components/navbar";
import Footer from "@/components/footer";
import Hero from "@/components/hero";
import StatsBar from "@/components/stats-bar";
import { VibeTiles } from "@/components/home/vibe-tiles";
import { FeaturedListingsView } from "@/components/featured-listings";
import TopCities from "@/components/top-cities";
import HowItWorks from "@/components/how-it-works";
import TrustSection from "@/components/trust-section";
import { WaitlistCta } from "@/components/home/waitlist-cta";
import { HostNotFound, HostProfileSkeleton, HostProfileView, type HostProfileData, type HostReview } from "@/components/home/host-profile";
import { LandlordBadges } from "@/components/landlord-badges";
import { NotificationBellView } from "@/components/notification-bell";
import { NotificationListView, type NotificationItem } from "@/components/notifications/notification-list";
import { UserMenuView, type AccountUser } from "@/components/user-menu";
import { AuthLayout } from "@/components/home/auth-layout";
import { CityDirectory } from "@/app/cities/city-directory";
import type { ListingCardData } from "@/components/listing-card";
import { TOP_CITIES } from "@/lib/cities";

export type ShellSection = "navbar" | "home" | "footer" | "host" | "cities" | "badges" | "errors" | "auth";

// ---------------------------------------------------------------------------
// Fixtures (no Convex calls)
// ---------------------------------------------------------------------------

const U = (id: string) => `https://images.unsplash.com/${id}?w=1200&q=70&auto=format&fit=crop`;
const PHOTOS = [
  U("photo-1586023492125-27b2c045efd7"),
  U("photo-1502672260266-1c1ef2d93688"),
  U("photo-1522708323590-d24dbb6b0267"),
  U("photo-1505691938895-1758d7feb511"),
];
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 18);

const LISTINGS: ListingCardData[] = [
  {
    _id: "l1",
    title: "Quiet two-bedroom near the Medical Center",
    city: "Houston",
    state: "TX",
    price: 2400,
    bedrooms: 2,
    bathrooms: 2,
    propertyType: "Apartment",
    photos: [PHOTOS[0], PHOTOS[1]],
    petFriendly: true,
    utilitiesIncluded: true,
    tags: ["setting:medical-district", "audience:travel-nurse", "feature:quiet"],
    featured: true,
    ratingAvg: 4.9,
    ratingCount: 12,
    minStay: 1,
  },
  {
    _id: "l2",
    title: "Timber cabin with a wood stove",
    city: "Flagstaff",
    state: "AZ",
    price: 1950,
    bedrooms: 1,
    bathrooms: 1,
    propertyType: "Cabin",
    photos: [PHOTOS[2]],
    tags: ["style:rustic", "season:winter", "feature:fireplace"],
    minStay: 2,
  },
  {
    _id: "l3",
    title: "Loft with a dedicated desk and fiber internet",
    city: "Denver",
    state: "CO",
    price: 2300,
    bedrooms: 0,
    bathrooms: 1,
    propertyType: "Loft",
    photos: [PHOTOS[3]],
    parkingIncluded: true,
    tags: ["audience:remote-work", "feature:fast-wifi"],
    ratingAvg: 4.7,
    ratingCount: 3,
    minStay: 1,
  },
  {
    _id: "l4",
    title: "Gulf-view condo for the winter",
    city: "Sarasota",
    state: "FL",
    price: 3100,
    bedrooms: 2,
    bathrooms: 2,
    propertyType: "Condo",
    photos: [],
    tags: ["setting:beach", "season:snowbird"],
    minStay: 3,
  },
];

const NOTIFICATIONS: NotificationItem[] = [
  { _id: "n1", type: "booking_requested", title: "New booking request", body: "Jordan requested Jan 5 to Mar 4 at Quiet two-bedroom.", link: "/dashboard/reservations", read: false, createdAt: NOW - 20 * 60_000 },
  { _id: "n2", type: "message", title: "New message from Priya", body: "Is street parking easy to find in the evening?", link: "/dashboard/messages", read: false, createdAt: NOW - 3 * 3_600_000 },
  { _id: "n3", type: "listing_approved", title: "Your listing is live", body: "Timber cabin with a wood stove is now public.", link: "/dashboard/landlord/listings", read: true, createdAt: NOW - 2 * DAY },
];

const USER: AccountUser = { name: "Alex Rivera", email: "alex@example.com", avatar: null, role: "landlord" };

const HOST: HostProfileData = {
  _id: "u1",
  name: "Alex",
  avatar: null,
  city: "Houston",
  state: "TX",
  occupation: "Nurse practitioner and part-time host",
  bio: "I host furnished homes near the Medical Center for clinicians on contract. Ask me anything about the neighborhood.",
  role: "landlord",
  createdAt: Date.UTC(2025, 2, 14),
  phoneVerified: true,
  identityVerified: true,
  linkedinVerified: false,
  responseRate: 0.96,
  responseTimeHours: 3.5,
  languages: ["English", "Spanish"],
  activeListingCount: 3,
  reviewCount: 14,
  reviewAvg: 4.86,
};

const REVIEWS: HostReview[] = [
  {
    _id: "r1",
    rating: 5,
    comment: "Spotless, quiet and ten minutes from the hospital. Alex answered every question within the hour.",
    createdAt: NOW - 20 * DAY,
    verifiedStay: true,
    reviewer: { name: "Priya", avatar: null },
    listing: { title: "Quiet two-bedroom near the Medical Center" },
    hostResponse: "Thank you, Priya. You were a great guest.",
    hostResponseAt: NOW - 18 * DAY,
  },
  {
    _id: "r2",
    rating: 4,
    comment: "Great location and a comfortable bed. The washer was a little loud.",
    createdAt: NOW - 70 * DAY,
    verifiedStay: true,
    reviewer: { name: "Marcus", avatar: null },
    listing: { title: "Quiet two-bedroom near the Medical Center" },
  },
];

const noop = () => {};

// ---------------------------------------------------------------------------

function Frame({ title, children, bleed = false }: { title: string; children: ReactNode; bleed?: boolean }) {
  return (
    <section className="border-b-4 border-dashed border-border py-6">
      <h2 className="mx-auto max-w-7xl px-4 pb-4 font-mono text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:px-6 lg:px-8">
        {title}
      </h2>
      <div className={bleed ? "" : "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"}>{children}</div>
    </section>
  );
}

function NavbarStates() {
  const bellPanel = (
    <NotificationListView items={NOTIFICATIONS} compact onOpen={noop} onMarkRead={noop} onMarkAllRead={noop} />
  );
  return (
    <>
      <Frame title="User menu: open (host)">
        <div className="flex h-[520px] items-start justify-end">
          <UserMenuView user={USER} onSwitchRole={noop} onSignOut={noop} defaultOpen />
        </div>
      </Frame>
      <Frame title="Navbar: signed out (top of page)" bleed>
        <NavbarView pathname="/" auth={{ status: "signed-out" }} scrolled={false} />
      </Frame>
      <Frame title="Navbar: loading" bleed>
        <NavbarView pathname="/search" auth={{ status: "loading" }} scrolled={false} />
      </Frame>
      <Frame title="Navbar: signed in, scrolled (translucent), unread badges" bleed>
        <div className="bg-[linear-gradient(90deg,hsl(var(--secondary)),hsl(var(--accent)))]">
          <NavbarView
            pathname="/how-it-works"
            auth={{ status: "signed-in", user: USER, unreadMessages: 3, unreadNotifications: 2 }}
            scrolled
            bell={<NotificationBellView count={2} panel={bellPanel} />}
            account={<UserMenuView user={USER} onSwitchRole={noop} onSignOut={noop} />}
            onSwitchRole={noop}
            onSignOut={noop}
          />
        </div>
      </Frame>
      <Frame title="Notification bell: open">
        {/* translateZ contains the mobile panel's fixed positioning inside this frame. */}
        <div className="relative flex h-[460px] items-start justify-end [transform:translateZ(0)]">
          <NotificationBellView count={2} panel={bellPanel} defaultOpen />
        </div>
      </Frame>
      <Frame title="Notification bell: open, empty">
        <div className="relative flex h-[300px] items-start justify-end [transform:translateZ(0)]">
          <NotificationBellView
            count={0}
            panel={<NotificationListView items={[]} compact onOpen={noop} onMarkRead={noop} onMarkAllRead={noop} />}
            defaultOpen
          />
        </div>
      </Frame>
    </>
  );
}

function HomeSections() {
  return (
    <>
      <Frame title="Hero" bleed>
        <Hero />
      </Frame>
      <Frame title="Capabilities strip (replaces stats)" bleed>
        <StatsBar />
      </Frame>
      <Frame title="Browse by vibe" bleed>
        <VibeTiles />
      </Frame>
      <Frame title="Featured: data" bleed>
        <FeaturedListingsView listings={LISTINGS} />
      </Frame>
      <Frame title="Featured: loading" bleed>
        <FeaturedListingsView listings={undefined} />
      </Frame>
      <Frame title="Featured: empty" bleed>
        <FeaturedListingsView listings={[]} />
      </Frame>
      <Frame title="Top cities" bleed>
        <TopCities />
      </Frame>
      <Frame title="How it works" bleed>
        <HowItWorks />
      </Frame>
      <Frame title="Host value proposition" bleed>
        <TrustSection />
      </Frame>
      <Frame title="Waitlist CTA" bleed>
        <WaitlistCta />
      </Frame>
    </>
  );
}

function HostStates() {
  return (
    <>
      <Frame title="Host profile: data" bleed>
        <HostProfileView host={HOST} listings={LISTINGS.slice(0, 3)} reviews={REVIEWS} canLoadMoreReviews onLoadMoreReviews={noop} />
      </Frame>
      <Frame title="Host profile: new host, no listings, no reviews, no response stats" bleed>
        <HostProfileView
          host={{
            ...HOST,
            name: "Sam",
            bio: undefined,
            occupation: undefined,
            languages: [],
            phoneVerified: false,
            identityVerified: false,
            responseRate: undefined,
            responseTimeHours: undefined,
            activeListingCount: 0,
            reviewCount: 0,
            reviewAvg: null,
          }}
          listings={[]}
          reviews={[]}
        />
      </Frame>
      <Frame title="Host profile: lists loading" bleed>
        <HostProfileView host={HOST} listings={undefined} reviews={undefined} />
      </Frame>
      <Frame title="Host profile: first load skeleton" bleed>
        <HostProfileSkeleton />
      </Frame>
      <Frame title="Host profile: not found" bleed>
        <HostNotFound />
      </Frame>
    </>
  );
}

export function ShellGallery({ only }: { only?: ShellSection }) {
  const show = (s: ShellSection) => !only || only === s;
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-border px-4 py-4 sm:px-6 lg:px-8">
        <p className="text-sm font-semibold text-foreground">Shell gallery</p>
        <p className="text-xs text-muted-foreground">Fixture data only. Use ?only=navbar|home|footer|host|cities|badges|errors|auth</p>
      </header>
      <main id="main">
        {show("navbar") && <NavbarStates />}
        {show("home") && <HomeSections />}
        {show("footer") && (
          <Frame title="Footer" bleed>
            <Footer />
          </Frame>
        )}
        {show("host") && <HostStates />}
        {show("cities") && (
          <>
            <Frame title="City directory">
              <CityDirectory cities={TOP_CITIES} />
            </Frame>
            <Frame title="City directory: no match">
              <CityDirectory cities={TOP_CITIES} defaultQuery="Atlantis" />
            </Frame>
          </>
        )}
        {show("badges") && (
          <Frame title="Host badges (all earned)">
            <LandlordBadges identityVerified phoneVerified linkedinVerified responseRate={0.97} responseTimeHours={2} reviewAvg={4.9} reviewCount={22} />
          </Frame>
        )}
        {show("errors") && (
          <Frame title="Not found (host)" bleed>
            <HostNotFound />
          </Frame>
        )}
        {show("auth") && (
          <Frame title="Auth layout (Clerk form replaced by a placeholder)" bleed>
            <AuthLayout title="Welcome back" subtitle="Sign in to your account">
              <div className="flex h-80 w-full items-center justify-center rounded-xl border border-dashed border-border bg-card text-sm text-muted-foreground">
                Clerk sign-in form
              </div>
            </AuthLayout>
          </Frame>
        )}
      </main>
    </div>
  );
}
