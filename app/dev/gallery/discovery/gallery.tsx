"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SearchBar } from "@/components/search-bar";
import { IntentSearch } from "@/components/search/intent-search";
import { IntentChips } from "@/components/search/intent-chips";
import { ListingFilters } from "@/components/listing-filters";
import { Pagination, ResultCount, ResultsGrid, ResultsGridSkeleton, SearchEmptyState, SortSelect, ViewToggle } from "@/components/search/search-ui";
import { placeListings } from "@/components/search/geo";
import LeafletMap from "@/components/leaflet-map";
import { ListingCard, ListingCardSkeleton, type ListingCardData } from "@/components/listing-card";
import { ListingDetailView } from "@/components/listing/listing-detail-view";
import { HostCard, ListingDetailSkeleton } from "@/components/listing/listing-sections";
import { BookingRequestCard } from "@/components/booking/booking-request-card";
import { AvailabilityCalendar } from "@/components/availability-calendar";
import { ReviewCard } from "@/components/review-card";
import { StarRating } from "@/components/star-rating";
import { ContactModal } from "@/components/contact-modal";
import { ReportDialog } from "@/components/report-dialog";
import { DAY_MS, addMonthsUtc, todayUtc, type DayRange } from "@/components/listing/dates";
import type { ListingDetail, ListingReview } from "@/components/listing/types";
import { intentChips, parseIntent, type SearchIntent } from "@/lib/intent";
import type { SearchSort, SearchView } from "@/components/search/search-params";

export type GallerySection = "search" | "cards" | "map" | "detail" | "booking" | "parts";

// ---------------------------------------------------------------------------
// Fixtures (no Convex calls)
// ---------------------------------------------------------------------------

const U = (id: string) => `https://images.unsplash.com/${id}?w=1200&q=70&auto=format&fit=crop`;
const PHOTOS = [
  U("photo-1586023492125-27b2c045efd7"),
  U("photo-1502672260266-1c1ef2d93688"),
  U("photo-1522708323590-d24dbb6b0267"),
  U("photo-1505691938895-1758d7feb511"),
  U("photo-1493809842364-78817add7ffb"),
  U("photo-1560448204-e02f11c3d0e2"),
];

const CARDS: ListingCardData[] = [
  {
    _id: "fixture_cabin_sedona",
    title: "Juniper ridge cabin with wood stove and red rock views",
    city: "Phoenix",
    state: "AZ",
    price: 1950,
    bedrooms: 2,
    bathrooms: 1,
    propertyType: "Cabin",
    photos: [PHOTOS[0], PHOTOS[3], PHOTOS[4]],
    petFriendly: true,
    tags: ["style:rustic", "season:winter", "feature:fireplace", "feature:views"],
    featured: true,
    ratingAvg: 4.8,
    ratingCount: 12,
    minStay: 1,
    lat: 33.45,
    lng: -112.07,
  },
  {
    _id: "fixture_loft_chicago",
    title: "Sunny West Loop loft near the medical district",
    city: "Chicago",
    state: "IL",
    price: 2650,
    bedrooms: 1,
    bathrooms: 1,
    propertyType: "Loft",
    photos: [PHOTOS[1], PHOTOS[2]],
    tags: ["style:industrial", "setting:medical-district", "feature:fast-wifi"],
    ratingCount: 0,
    minStay: 3,
  },
  {
    _id: "fixture_condo_sandiego",
    title: "Beach condo, utilities included, two blocks to the sand",
    city: "San Diego",
    state: "CA",
    price: 3400,
    bedrooms: 2,
    bathrooms: 2,
    propertyType: "Condo",
    photos: [PHOTOS[5], PHOTOS[1], PHOTOS[0]],
    utilitiesIncluded: true,
    tags: ["setting:beach", "audience:travel-nurse"],
    ratingAvg: 4.6,
    ratingCount: 7,
    minStay: 2,
  },
  {
    _id: "fixture_studio_boston",
    title: "Quiet studio for a travel nurse, walk to Longwood",
    city: "Boston",
    state: "MA",
    price: 2100,
    bedrooms: 0,
    bathrooms: 1,
    propertyType: "Studio",
    photos: [],
    tags: ["audience:travel-nurse", "feature:quiet"],
    ratingCount: 0,
    minStay: 1,
  },
  {
    _id: "fixture_unplaceable",
    title: "Farmhouse outside town (no coordinates, city not in list)",
    city: "Marfa",
    state: "TX",
    price: 1500,
    bedrooms: 3,
    bathrooms: 2,
    propertyType: "House",
    photos: [PHOTOS[4]],
    tags: ["style:farmhouse", "setting:rural"],
    ratingCount: 0,
    minStay: 1,
  },
];

const FACETS = {
  tags: [
    { id: "audience:travel-nurse", count: 18 },
    { id: "style:rustic", count: 9 },
    { id: "season:winter", count: 7 },
    { id: "feature:fast-wifi", count: 22 },
  ],
  propertyTypes: [
    { type: "Apartment", count: 31 },
    { type: "Cabin", count: 6 },
    { type: "Condo", count: 12 },
  ],
};

function useFixtureDetail() {
  return useMemo(() => {
    const today = todayUtc();
    const listing: ListingDetail = {
      _id: "fixture_cabin_sedona",
      title: "Juniper ridge cabin with wood stove and red rock views",
      description:
        "A two-bedroom cabin on a quiet juniper ridge, set up for monthly stays.\n\nThe main room has a wood stove, a dedicated desk with a monitor and fast fiber internet. The kitchen is fully equipped, and the covered porch looks out over the canyon.\n\nGreat for remote workers, travel nurses on a winter contract, or anyone who wants a slower month in the desert. Pets are welcome with a short note to the host.",
      city: "Phoenix",
      state: "AZ",
      zip: "85001",
      price: 1950,
      bedrooms: 2,
      bathrooms: 1,
      propertyType: "Cabin",
      photos: PHOTOS,
      amenities: ["WiFi", "Kitchen", "Washer/Dryer", "Heating", "Air Conditioning", "Parking", "Dishwasher", "TV", "Workspace", "Fireplace", "Outdoor grill", "Hair dryer"],
      tags: ["style:rustic", "setting:desert", "season:winter", "audience:remote-work", "feature:fireplace", "feature:views", "feature:workspace"],
      petFriendly: true,
      utilitiesIncluded: true,
      parkingIncluded: true,
      featured: true,
      ratingAvg: 4.8,
      ratingCount: 3,
      minStay: 1,
      maxStay: 6,
      maxGuests: 3,
      availableFrom: today + 5 * DAY_MS,
      securityDeposit: 1000,
      cleaningFee: 150,
      cancellationPolicy: "moderate",
      houseRules: "No smoking indoors.\nQuiet hours 10pm to 7am.\nPets welcome; please keep them off the beds.",
      status: "active",
      landlordId: "fixture_host",
      host: {
        _id: "fixture_host",
        name: "Dana",
        createdAt: Date.UTC(2023, 2, 1),
        occupation: "Architect",
        bio: "I restore old cabins and rent them to people who need a calm base for a few months.",
        identityVerified: true,
        phoneVerified: true,
        responseRate: 0.96,
        responseTimeHours: 2.5,
        activeListingCount: 2,
        reviewCount: 9,
        reviewAvg: 4.8,
      },
      video: null,
      viewer: { isOwner: false, isAdmin: false, canSeeAddress: false },
    };
    const bookedRanges: DayRange[] = [{ start: addMonthsUtc(today, 2), end: addMonthsUtc(today, 3) }];
    const calendarBlocks = [{ startDate: today + 20 * DAY_MS, endDate: today + 24 * DAY_MS, type: "unavailable" }];
    const reviews: ListingReview[] = [
      {
        _id: "r1",
        rating: 5,
        comment: "Exactly as described. The desk setup made a month of remote work easy, and Dana answered every question within the hour.",
        createdAt: Date.UTC(2026, 9, 12),
        verifiedStay: true,
        cleanliness: 5,
        accuracy: 5,
        communication: 5,
        location: 4,
        value: 5,
        reviewer: { name: "Jordan" },
      },
      {
        _id: "r2",
        rating: 4,
        comment: "Cozy and quiet. The road up is steep in snow, so plan for that.",
        createdAt: Date.UTC(2026, 1, 3),
        verifiedStay: true,
        cleanliness: 4,
        accuracy: 4,
        communication: 5,
        location: 4,
        value: 4,
        hostResponse: "Thanks, Jordan! I've added a note about winter driving to the house guide.",
        hostResponseAt: Date.UTC(2026, 1, 5),
        reviewer: { name: "Priya" },
      },
    ];
    return { listing, bookedRanges, calendarBlocks, reviews };
  }, []);
}

// ---------------------------------------------------------------------------

function Block({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <section className="border-t border-border py-10">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      {note && <p className="mt-1 text-sm text-muted-foreground">{note}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function DiscoveryGallery({ only }: { only?: GallerySection }) {
  const show = (s: GallerySection) => !only || only === s;
  const [intent, setIntent] = useState<SearchIntent>(() => parseIntent("rustic winter cabin in Arizona, pet friendly, under $2k"));
  const [sort, setSort] = useState<SearchSort | undefined>();
  const [view, setView] = useState<SearchView>("split");
  const [page, setPage] = useState(2);
  const [saved, setSaved] = useState<Set<string>>(new Set(["fixture_loft_chicago"]));
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [stars, setStars] = useState(4);
  const [contactOpen, setContactOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const fx = useFixtureDetail();
  const toggleSave = (id: string) =>
    setSaved((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const { points, unplaced } = useMemo(() => placeListings(CARDS), []);
  const blocked = [...fx.bookedRanges, ...fx.calendarBlocks.map((b) => ({ start: b.startDate, end: b.endDate }))];

  if (only === "detail") {
    return (
      <ListingDetailView
        listing={fx.listing}
        blocked={blocked}
        calendarBlocks={fx.calendarBlocks}
        bookedRanges={fx.bookedRanges}
        reviews={fx.reviews}
        reviewsStatus="more"
        onLoadMoreReviews={() => undefined}
        isSignedIn
        saved={saved.has(fx.listing._id)}
        onToggleSave={() => toggleSave(fx.listing._id)}
        onMessageHost={() => setContactOpen(true)}
        onReport={() => setReportOpen(true)}
        currentHref="/dev/gallery/discovery?only=detail"
      />
    );
  }

  return (
    <div className="mx-auto max-w-screen-2xl px-4 pb-24 pt-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">Discovery gallery</h1>
      <p className="mt-1 text-sm text-muted-foreground">Search and listing components with fixture data. No backend calls.</p>

      {show("search") && (
        <>
          <Block title="Intent search: hero variant (SearchBar)" note="Type to see live chips and city/tag suggestions.">
            <div className="rounded-xl bg-primary p-6 sm:p-10">
              <SearchBar defaultValue="Rustic winter cabin in Arizona, pet friendly, under $2k" />
            </div>
          </Block>
          <Block title="Intent search: page variant + understood chips">
            <IntentSearch defaultValue={intent.raw} showChips={false} onSubmit={setIntent} />
            <IntentChips className="mt-3" chips={intentChips(intent)} label="We understood" onRemove={() => undefined} />
          </Block>
          <Block title="Filter bar, sort, view toggle, count">
            <div className="flex flex-wrap items-center gap-2">
              <ListingFilters
                intent={intent}
                facets={FACETS}
                onChange={(p) => setIntent((i) => ({ ...i, ...p }))}
                onReset={() => setIntent({ raw: "", text: "", tags: [] })}
                total={37}
                approximate
                className="w-full min-w-0 md:w-auto md:flex-1"
              />
              <SortSelect value={sort} onChange={setSort} />
              <ViewToggle value={view} onChange={setView} />
            </div>
            <div className="mt-4 flex gap-8">
              <ResultCount total={37} approximate />
              <ResultCount loading />
            </div>
          </Block>
          <Block title="Empty state">
            <SearchEmptyState chips={intentChips(intent)} intent={intent} onRemoveChip={() => undefined} onReset={() => undefined} cityHref={() => "#"} />
          </Block>
        </>
      )}

      {show("cards") && (
        <>
          <Block title="Results grid (list view)" note="Hearts toggle locally; second card is saved; first is featured with a rating.">
            <ResultsGrid listings={CARDS.slice(0, 4)} savedSet={saved} onToggleSave={toggleSave} selectedId={selected} />
            <Pagination page={page} total={120} pageSize={24} hasMore={page < 5} onPage={setPage} />
          </Block>
          <Block title="Card skeletons (same geometry)">
            <ResultsGridSkeleton count={4} />
          </Block>
          <Block title="Single card, no heart (as used on host profiles)">
            <div className="max-w-sm">
              <ListingCard listing={CARDS[2]} />
            </div>
            <div className="mt-4 max-w-sm">
              <ListingCardSkeleton />
            </div>
          </Block>
        </>
      )}

      {show("map") && (
        <Block title="Split view: list + map" note={`Hover a card to preview its pin; ${unplaced} fixture listing cannot be placed and is counted, not dropped.`}>
          <div className="grid gap-6 lg:grid-cols-2">
            <ResultsGrid
              listings={CARDS}
              columns="split"
              savedSet={saved}
              onToggleSave={toggleSave}
              selectedId={selected}
              onHoverChange={setHovered}
            />
            <div className="relative h-[560px] overflow-hidden rounded-xl border border-border lg:sticky lg:top-20">
              <LeafletMap points={points} selectedId={selected} hoveredId={hovered} onSelect={setSelected} onSearchArea={() => undefined} fitKey="fixture" />
              {unplaced > 0 && (
                <p className="pointer-events-none absolute bottom-3 left-3 z-[500] rounded-full bg-card/95 px-3 py-1.5 text-xs font-medium shadow-md">
                  {unplaced} listing not shown on map
                </p>
              )}
            </div>
          </div>
        </Block>
      )}

      {show("booking") && (
        <Block title="Booking request card" note="Guest (signed in), signed out, and owner variants.">
          <div className="grid items-start gap-6 lg:grid-cols-3">
            <BookingRequestCard listing={fx.listing} blocked={blocked} viewer={{ isOwner: false, isSignedIn: true }} />
            <BookingRequestCard listing={{ ...fx.listing, petFriendly: false, cleaningFee: undefined }} blocked={blocked} viewer={{ isOwner: false, isSignedIn: false }} />
            <BookingRequestCard listing={fx.listing} blocked={blocked} viewer={{ isOwner: true, isSignedIn: true }} />
          </div>
        </Block>
      )}

      {show("parts") && (
        <>
          <Block title="Availability calendar (read-only, public)">
            <div className="max-w-3xl">
              <AvailabilityCalendar blocks={fx.calendarBlocks} bookedRanges={fx.bookedRanges} availableFrom={fx.listing.availableFrom} />
            </div>
          </Block>
          <Block title="Availability calendar (host, editable)">
            <div className="max-w-3xl">
              <AvailabilityCalendar
                blocks={[{ _id: "b1", ...fx.calendarBlocks[0], note: "Family visiting" }]}
                editable
                onAddBlock={() => undefined}
                onRemoveBlock={() => undefined}
              />
            </div>
          </Block>
          <Block title="Host card, reviews, stars">
            <div className="grid gap-6 lg:grid-cols-2">
              {fx.listing.host && <HostCard host={fx.listing.host} onMessage={() => setContactOpen(true)} />}
              <div className="space-y-4">
                {fx.reviews.map((r) => (
                  <ReviewCard
                    key={r._id}
                    rating={r.rating}
                    comment={r.comment}
                    reviewerName={r.reviewer?.name ?? "Guest"}
                    createdAt={r.createdAt}
                    verifiedStay={r.verifiedStay}
                    hostResponse={r.hostResponse}
                    hostResponseAt={r.hostResponseAt}
                    hostName="Dana"
                  />
                ))}
                <div className="flex items-center gap-6">
                  <StarRating rating={4.5} />
                  <StarRating rating={stars} interactive onChange={setStars} label="Your rating" />
                </div>
              </div>
            </div>
          </Block>
          <Block title="Dialogs">
            <div className="flex gap-3">
              <Button onClick={() => setContactOpen(true)}>Contact modal (success state)</Button>
              <Button variant="outline" onClick={() => setReportOpen(true)}>
                Report dialog
              </Button>
            </div>
          </Block>
          <Block title="Detail skeleton">
            <ListingDetailSkeleton />
          </Block>
        </>
      )}

      <ContactModal
        open={contactOpen}
        onOpenChange={setContactOpen}
        listingId={fx.listing._id}
        listingTitle={fx.listing.title}
        hostName="Dana"
        initialConversationId="fixture_conversation"
      />
      <ReportDialog targetType="listing" targetId={fx.listing._id} open={reportOpen} onOpenChange={setReportOpen} />
    </div>
  );
}
