"use client";

import {
  PropertySectionNav,
  PropertyDescription,
  PropertyAmenities,
  amenityIcon,
} from "@/components/public-experience/property-sections";
import { usePublicAuth } from "@/components/public-experience/auth-context";
import { RemoveSavedDialog } from "@/components/remove-saved-dialog";
import { ShareListingButton } from "@/components/share-listing-button";
import { ListingResponseTime } from "@/components/response-rate-panel";
import { ListingPhoneContact } from "@/components/listing-phone-contact";
import { PropertyUnits } from "@/components/property-units";
import { ListingDetails } from "@/components/listing-details";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Bed, Heart, Shield } from "@/components/icons";
import { toast } from "sonner";
import { errorMessage } from "@/lib/errors";
import { ListingSkeleton } from "./listing-skeleton";
import { canChooseMode } from "@/lib/dashboard-access";
import { WorkspaceSwitch } from "@/components/auth/workspace-switch";
import { ProfileAvatar } from "@/components/profile-avatar";
import { PhotoGallery } from "@/components/photo-gallery";
import { ListingVideo } from "@/components/listing-video";
import {
  CANCELLATION_POLICIES,
  CANCELLATION_POLICY_NOTE,
} from "@/lib/listing-details";
import { BookingInquiry } from "@/components/booking-inquiry";
import { ReportDialog } from "@/components/report-dialog";
import { ContactModal } from "@/components/contact-modal";
import { ListingCard, type ListingCardData } from "@/components/listing-card";
import LeafletMap from "@/components/leaflet-map";
import { PublicReviews } from "@/components/public-reviews";
import { ReviewForm } from "@/components/review-form";
import { LandlordBadges } from "@/components/landlord-badges";
import { AvailabilityCalendar } from "@/components/availability-calendar";
import {
  useListingPageView,
  useListingObservation,
} from "@/components/use-listing-observation";
import { formatPrice, formatStayDate } from "@/lib/utils";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";

/**
 * The interactive listing page. `page.tsx` (a server component) renders it and
 * adds the metadata and JSON-LD; everything a visitor sees and does is here.
 */
export default function ListingClient({ id }: { id: string }) {
  const router = useRouter();
  const openAuth = usePublicAuth();
  const { user: authUser, isLoaded: authLoaded } = useAuthState();

  const [contactOpen, setContactOpen] = useState(false);
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [saveOptimistic, setSaveOptimistic] = useState<boolean | null>(null);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  useEffect(() => {
    setConfirmRemoval(false);
    setIsSaved(false);
    setSaveOptimistic(null);
  }, [id, authUser?.id]);

  // Fetch listing
  const listing = useQuery(api.listings.getById, { id: id as Id<"listings"> });

  // Fetch current user's Convex record
  const convexUser = useCurrentAccount();

  // Check if saved
  const savedStatus = useQuery(
    api.saved.isSaved,
    convexUser && listing
      ? { tenantId: convexUser._id, listingId: listing._id }
      : "skip",
  );

  // Mutations
  const saveListing = useMutation(api.saved.save);
  const unsaveListing = useMutation(api.saved.unsave);
  useListingPageView(listing?._id);
  const recordShare = useListingObservation("shares");

  // Featured listings for "Similar" section
  const featuredListings = useQuery(api.listings.getFeatured);

  // Availability blocks for this listing
  const availabilityBlocks = useQuery(
    api.availability.getByListing,
    listing?._id ? { listingId: listing._id } : "skip",
  );

  // Reviews for this listing
  const ratingStats = useQuery(
    api.reviews.getAverageRating,
    listing?.landlordId
      ? { landlordId: listing.landlordId, listingId: listing._id }
      : "skip",
  );

  // Sync saved status
  useEffect(() => {
    if (savedStatus !== undefined) {
      setIsSaved(savedStatus);
      setSaveOptimistic(null);
    }
  }, [savedStatus]);

  const displaySaved = saveOptimistic !== null ? saveOptimistic : isSaved;

  const changeSaved = async (next: boolean) => {
    if (saveBusy) return;
    if (!authLoaded) return;
    if (!authUser) {
      openAuth();
      return;
    }
    if (convexUser === null) {
      router.push("/onboarding");
      return;
    }
    if (!convexUser || !listing) return;
    if (convexUser.role !== "tenant" && !convexUser.activeMode) {
      toast.error("Saving rentals requires a traveler account.");
      return;
    }

    setSaveBusy(true);
    setSaveOptimistic(next);

    try {
      if (next) {
        await saveListing({ tenantId: convexUser._id, listingId: listing._id });
        toast.success("Saved to your list");
      } else {
        await unsaveListing({
          tenantId: convexUser._id,
          listingId: listing._id,
        });
        toast.success("Removed from saved");
      }
    } catch (error) {
      setSaveOptimistic(null);
      toast.error(
        errorMessage(error, "Something went wrong. Please try again."),
      );
    } finally {
      setSaveBusy(false);
    }
    setConfirmRemoval(false);
  };
  const handleSaveToggle = () => {
    if (displaySaved) setConfirmRemoval(true);
    else void changeSaved(true);
  };

  const handleContactClick = () => {
    if (!authLoaded) return;
    if (!authUser) {
      openAuth(`/listings/${id}`);
      return;
    }
    if (convexUser === null) {
      router.push("/onboarding");
      return;
    }
    if (!convexUser) return;
    if (convexUser.role !== "tenant" && !convexUser.activeMode) {
      toast.error(
        "Contacting owners about a stay requires a traveler account.",
      );
      return;
    }
    setContactOpen(true);
  };

  // Loading state
  if (listing === undefined) {
    return <ListingSkeleton />;
  }

  // Not found
  if (listing === null) {
    return (
      <div className="public-detail w-property">
        <div className="w-property-state">
          <h1>This rental is not available</h1>
          <p>
            The owner may have paused or removed it. Similar monthly stays are
            waiting in search.
          </p>
          <Link className="w-black-button" href="/search">
            Browse rentals
          </Link>
        </div>
      </div>
    );
  }

  const {
    title,
    city,
    state,
    price,
    bedrooms,
    bathrooms,
    propertyType,
    photos,
    petFriendly,
    parkingIncluded,
    utilitiesIncluded,
    availableFrom,
    minStay,
    description,
    amenities,
    landlord,
    landlordId,
  } = listing;

  const landlordName = landlord?.name ?? "Property owner";
  const landlordAvatar = landlord?.avatar;

  const similarListings = ((featuredListings ?? []) as ListingCardData[])
    .filter((l: ListingCardData) => l._id !== listing._id)
    .slice(0, 3);

  return (
    <div className="public-detail w-property">
      <PropertySectionNav
        price={price}
        showRooms={!!listing.details?.rooms.length}
      />
      <div className="public-detail-inner">
        {listing.canManage && (
          <section role="status" className="w-property-manager-notice">
            <strong>
              {listing.isPublic
                ? "You manage this rental"
                : "Private listing preview"}
            </strong>
            <p>
              {listing.isPublic
                ? "This rental is currently public. Traveler controls are shown to traveler accounts."
                : "Only authorized managers can view this draft. It is not available to travelers."}
            </p>
            <Link href={`/dashboard/landlord/listings/${listing._id}/edit`}>
              Edit listing
            </Link>
            <Link href="/dashboard/landlord/listings">
              Publication requirements
            </Link>
          </section>
        )}
        <PhotoGallery
          captions={listing.photoCaptions}
          photos={photos}
          title={title}
        />
        <div className="w-property-columns">
          <div className="w-property-main">
            <header className="w-property-heading">
              <div className="w-property-title-actions">
                <div>
                  <p>
                    {propertyType} in {city}, {state}
                  </p>
                  <h1>{title}</h1>
                </div>
                <div className="w-property-action-buttons">
                  {listing.isPublic &&
                    !listing.canManage &&
                    (!convexUser || convexUser.role === "tenant" || !!convexUser.activeMode) && (
                      <button
                        aria-label={
                          displaySaved
                            ? "Remove from wishlist"
                            : "Save to wishlist"
                        }
                        aria-pressed={displaySaved}
                        className="w-property-round-action"
                        disabled={
                          saveBusy ||
                          (authLoaded &&
                            !!authUser &&
                            (convexUser === undefined ||
                              (!!convexUser && savedStatus === undefined)))
                        }
                        onClick={handleSaveToggle}
                      >
                        <Heart
                          size={20}
                        />
                      </button>
                    )}
                  {listing.isPublic && (
                    <ShareListingButton
                      title={title}
                      onShared={() => recordShare([listing._id])}
                    />
                  )}
                </div>
              </div>
              <p className="w-property-fact-line">
                {bedrooms} {bedrooms === 1 ? "bedroom" : "bedrooms"}
                <span>·</span>
                {bathrooms} {bathrooms === 1 ? "bathroom" : "bathrooms"}
                {listing.maxOccupancy !== undefined && (
                  <>
                    <span>·</span>
                    {listing.maxOccupancy} guests maximum
                  </>
                )}
                {ratingStats && ratingStats.count > 0 && (
                  <>
                    <span>·</span>
                    <a href="#reviews">
                      ★ {ratingStats.average.toFixed(1)} ({ratingStats.count})
                    </a>
                  </>
                )}
              </p>
              {listing.unitName && (
                <p className="w-property-unit">{listing.unitName}</p>
              )}
              <div className="w-property-owner">
                <ProfileAvatar name={landlordName} src={landlordAvatar} size="lg" className="w-property-owner-avatar" />
                <div>
                  <Link href={`/landlords/${landlordId}`}>
                    Listed by {landlordName}
                  </Link>
                  <p>Property owner</p>
                  <ListingResponseTime listingId={listing._id} />
                  {ratingStats && ratingStats.count > 0 && landlord && (
                    <LandlordBadges
                      averageRating={ratingStats.average}
                      reviewCount={ratingStats.count}
                      memberSinceMs={landlord.createdAt}
                    />
                  )}
                </div>
              </div>
            </header>
            <section id="about" className="w-property-section">
              <h2>About the property</h2>
              <PropertyDescription description={description} />
            </section>
            <ListingVideo listingId={listing._id} title={title} />
            {!!listing.details &&
              (!!listing.details.rooms.length ||
                !!listing.details.bathroomDetails?.length) && (
                <section id="sleep" className="w-property-section">
                  <h2>
                    {listing.details.rooms.length
                      ? "Where you’ll sleep"
                      : "Bathroom details"}
                  </h2>
                  <div className="w-property-room-grid">
                    {listing.details.rooms.map((room, i) => (
                      <article key={i}>
                        <Bed size={26} aria-hidden />
                        <h3>{room.name}</h3>
                        <p>{room.beds}</p>
                      </article>
                    ))}
                  </div>
                  {!!listing.details.bathroomDetails?.length && (
                    <div className="w-property-bathrooms">
                      {listing.details.bathroomDetails.map((bath, i) => (
                        <article key={i}>
                          <h3>{bath.name}</h3>
                          <p>{bath.description}</p>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
            {listing.propertyGroupId && (
              <section className="w-property-section">
                <PropertyUnits
                  propertyGroupId={listing.propertyGroupId}
                  currentId={listing._id}
                />
              </section>
            )}
            <section id="amenities" className="w-property-section">
              <h2>Amenities</h2>
              {amenities.length ? (
                <PropertyAmenities
                  amenities={amenities}
                  renderIcon={(name) => {
                    const Icon = amenityIcon(name);
                    return <Icon size={22} aria-hidden />;
                  }}
                />
              ) : (
                <p className="w-property-muted">
                  Ask the owner which amenities are included.
                </p>
              )}
            </section>
            <section id="availability" className="w-property-section">
              <h2>Availability</h2>
              <p className="w-property-muted">
                {listing.calendarSyncThrough === 0
                  ? "Waiting for calendar availability confirmation."
                  : `Available from ${formatStayDate(availableFrom)}.`}{" "}
                Minimum stay: {Math.max(1, minStay)}{" "}
                {minStay === 1 ? "month" : "months"}.
              </p>
              {availabilityBlocks === undefined ? (
                <span
                  className="w-skeleton-block t-skeleton"
                  style={{ height: 256 }}
                  aria-hidden
                />
              ) : availabilityBlocks.length > 0 ||
                listing.calendarSyncThrough !== undefined ? (
                <AvailabilityCalendar
                  blocks={availabilityBlocks}
                  availableFrom={availableFrom}
                  syncThrough={listing.calendarSyncThrough}
                  editable={false}
                />
              ) : null}
            </section>
            <section id="reviews" className="w-property-section">
              <div className="w-property-section-heading">
                <h2>
                  {ratingStats && ratingStats.count > 0
                    ? `★ ${ratingStats.average.toFixed(1)} · ${ratingStats.count} ${ratingStats.count === 1 ? "review" : "reviews"}`
                    : "Reviews"}
                </h2>
                {listing.isPublic &&
                  !listing.canManage &&
                  authUser &&
                  convexUser &&
                  convexUser._id !== listing.landlordId && (
                    <button
                      className="w-property-pill"
                      onClick={() => setReviewFormOpen(true)}
                    >
                      Write a review
                    </button>
                  )}
              </div>
              <PublicReviews listingId={listing._id} />
              <Link
                className="w-property-inline-link"
                href={`/landlords/${landlordId}`}
              >
                See all owner reviews
              </Link>
            </section>
            <section id="location" className="w-property-section">
              <h2>Where you’ll be</h2>
              <p className="w-property-muted">
                {city}, {state}
              </p>
              {listing.mapLatitude !== undefined &&
              listing.mapLongitude !== undefined ? (
                <>
                  <div className="w-property-map">
                    <LeafletMap
                      fitKey={listing._id}
                      selectedId={listing._id}
                      listings={[
                        {
                          id: listing._id,
                          title,
                          price,
                          lat: listing.mapLatitude,
                          lng: listing.mapLongitude,
                          city,
                          state,
                          bedrooms,
                          bathrooms,
                          photos,
                        },
                      ]}
                    />
                  </div>
                  <p className="w-property-map-caption">
                    Approximate property area. Confirm the exact location and
                    commute with the owner.
                  </p>
                </>
              ) : (
                <p className="w-property-muted">
                  A property area map has not been confirmed. Ask the owner
                  about the location before committing.
                </p>
              )}
            </section>
            <section id="rules" className="w-property-section w-property-rules">
              <h2>Things to know</h2>
              <ListingDetails
                details={
                  listing.details
                    ? { ...listing.details, rooms: [], bathroomDetails: [] }
                    : undefined
                }
                maxOccupancy={listing.maxOccupancy}
                petFriendly={petFriendly}
              />
              {listing.details?.cancellationPolicy && (
                <div>
                  <section>
                    <h2>Cancellation policy</h2>
                    <p>
                      <strong>
                        {
                          CANCELLATION_POLICIES[
                            listing.details.cancellationPolicy
                          ].label
                        }
                        .
                      </strong>{" "}
                      {
                        CANCELLATION_POLICIES[listing.details.cancellationPolicy]
                          .summary
                      }{" "}
                      {CANCELLATION_POLICY_NOTE}
                    </p>
                  </section>
                </div>
              )}
            </section>
          </div>
          <aside
            className="w-property-aside"
            aria-label="Request a monthly stay"
          >
            <div
              id="stay-request"
              className="public-detail-booking w-property-booking"
            >
              <div className="w-property-price">
                <strong>{formatPrice(price)}</strong>
                <span>per month</span>
              </div>
              {listing.isPublic &&
              !listing.canManage &&
              (!convexUser || convexUser.role === "tenant" || !!convexUser.activeMode) ? (
                <BookingInquiry
                  key={`${listing._id}:${convexUser?._id ?? "guest"}`}
                  listingId={listing._id}
                  minStay={minStay}
                  petFriendly={petFriendly}
                  needsProfile={!!authUser && convexUser === null}
                  maxOccupancy={listing.maxOccupancy}
                />
              ) : !listing.canManage && convexUser?.role === "landlord" && canChooseMode(convexUser) ? (
                <WorkspaceSwitch destination={`/listings/${id}`} />
              ) : (
                <p className="w-property-muted">
                  {listing.canManage
                    ? "You manage this rental. Open your dashboard to review traveler requests."
                    : "Stay requests are available to traveler accounts."}
                </p>
              )}
              <div className="w-property-owner-direct">
                <Shield size={18} aria-hidden />
                <span>Contact the property owner directly</span>
              </div>
            </div>
            {listing.isPublic &&
              !listing.canManage &&
              (!convexUser || convexUser.role === "tenant" || !!convexUser.activeMode) && (
                <div className="w-property-contact">
                  <button
                    className="w-property-contact-button"
                    onClick={handleContactClick}
                    disabled={
                      !authLoaded || (!!authUser && convexUser === undefined)
                    }
                  >
                    Contact property owner
                  </button>
                  <ListingPhoneContact listingId={listing._id} />
                </div>
              )}
            <div className="w-property-listing-id">
              Property ID: {listing.publicId ?? listing._id}
            </div>
            {listing.isPublic && !listing.canManage && (
              <ReportDialog listingId={listing._id} />
            )}
          </aside>
        </div>
        {similarListings.length > 0 && (
          <section className="w-property-similar">
            <header>
              <h2>More monthly stays</h2>
              <Link
                href={`/search?location=${encodeURIComponent(`${city}, ${state}`)}`}
              >
                See all in {city}
              </Link>
            </header>
            <div className="w-property-similar-grid">
              {similarListings.map((l) => (
                <ListingCard key={l._id} listing={l} />
              ))}
            </div>
          </section>
        )}
        <nav className="w-property-breadcrumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span>›</span>
          <Link href="/search">Rentals</Link>
          <span>›</span>
          <Link
            href={`/search?location=${encodeURIComponent(`${city}, ${state}`)}`}
          >
            {city}, {state}
          </Link>
          <span>›</span>
          <span>{title}</span>
        </nav>
      </div>
      {convexUser && listing.isPublic && !listing.canManage && (
        <ContactModal
          key={`${listing._id}:${convexUser._id}`}
          listingId={listing._id}
          landlordId={landlordId}
          landlordName={landlordName}
          isOpen={contactOpen}
          onClose={() => setContactOpen(false)}
        />
      )}
      {convexUser && (
        <ReviewForm
          listingId={listing._id}
          landlordId={landlordId}
          landlordName={landlordName}
          reviewerId={convexUser._id}
          isOpen={reviewFormOpen}
          onClose={() => setReviewFormOpen(false)}
        />
      )}
      <RemoveSavedDialog
        open={confirmRemoval}
        onOpenChange={setConfirmRemoval}
        onConfirm={() => void changeSaved(false)}
        busy={saveBusy}
      />
    </div>
  );
}
