"use client";

import { use } from "react";
import Link from "next/link";
import { useQuery, usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ListingCard } from "@/components/listing-card";
import { LandlordBadges } from "@/components/landlord-badges";
import { PublicReviews } from "@/components/public-reviews";
import { ProfileIdentity, ProfileSkeleton } from "@/components/public-profile";
import { CardSkeletonGrid } from "@/components/public-experience/motion";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function LandlordProfilePage({ params }: PageProps) {
  const { id } = use(params);

  const landlord = useQuery(api.users.getPublicProfile, {
    userId: id as Id<"users">,
  });

  const {
    results: listings,
    status: listingStatus,
    loadMore,
  } = usePaginatedQuery(
    api.publicOwnerListings.list,
    landlord ? { landlordId: landlord._id } : "skip",
    { initialNumItems: 10 },
  );

  const ratingStats = useQuery(
    api.reviews.getAverageRating,
    landlord ? { landlordId: landlord._id } : "skip",
  );

  if (landlord === undefined)
    return <ProfileSkeleton label="Loading owner profile…" />;

  if (landlord === null)
    return (
      <div className="w-property-state">
        <h1>This profile is not available</h1>
        <p>
          The owner may have closed their account, or the link is incorrect.
        </p>
        <Link className="w-black-button" href="/search">
          Browse rentals
        </Link>
      </div>
    );

  const displayName = landlord.displayName ?? landlord.name;
  const firstName = displayName.split(/\s+/)[0];
  const rated = !!ratingStats && ratingStats.count > 0;
  const listingLoading = listingStatus === "LoadingFirstPage";
  const hasMore =
    listingStatus === "CanLoadMore" || listingStatus === "LoadingMore";

  return (
    <>
      <ProfileIdentity
        role="Property owner"
        name={displayName}
        photo={landlord.profilePhoto ?? landlord.avatar}
        facts={[
          [landlord.city, landlord.state].filter(Boolean).join(", "),
          landlord.occupation,
          rated &&
            `★ ${ratingStats.average.toFixed(1)} (${ratingStats.count} ${ratingStats.count === 1 ? "review" : "reviews"})`,
        ]}
        createdAt={landlord.createdAt}
        verified={
          landlord.identityVerified
            ? landlord.identityTestMode
              ? "Test identity check"
              : "Identity verified"
            : null
        }
      >
        {rated && (
          <LandlordBadges
            averageRating={ratingStats.average}
            reviewCount={ratingStats.count}
            memberSinceMs={landlord.createdAt}
          />
        )}
      </ProfileIdentity>

      {landlord.bio && (
        <section className="w-property-section">
          <h2>About {firstName}</h2>
          <p className="w-property-description">{landlord.bio}</p>
        </section>
      )}

      {(landlord.petInfo || landlord.petPhoto) && (
        <section className="w-property-section">
          <h2>Pets</h2>
          {landlord.petInfo && (
            <p className="w-property-description">{landlord.petInfo}</p>
          )}
          {landlord.petPhoto && (
            <img
              className="w-profile-pet"
              src={landlord.petPhoto}
              alt={`${firstName}’s pet`}
            />
          )}
        </section>
      )}

      <section className="w-property-section" id="rentals">
        <h2>Rentals by {firstName}</h2>
        {listingLoading ? (
          <CardSkeletonGrid count={3} columns={3} label="Loading rentals…" />
        ) : listings.length === 0 ? (
          <p className="w-property-muted">
            {hasMore
              ? "No public rentals found yet. Load more to keep looking."
              : "No public rentals at the moment."}
          </p>
        ) : (
          <div className="w-profile-grid">
            {listings.map((listing) => (
              <ListingCard key={listing._id} listing={listing} />
            ))}
          </div>
        )}
        {hasMore && (
          <button
            type="button"
            className="w-property-pill w-profile-more"
            disabled={listingStatus === "LoadingMore"}
            onClick={() => loadMore(10)}
          >
            {listingStatus === "LoadingMore"
              ? "Checking…"
              : listings.length
                ? "Show more rentals"
                : "Check more rentals"}
          </button>
        )}
      </section>

      <section className="w-property-section" id="reviews">
        <h2>
          {rated
            ? `★ ${ratingStats.average.toFixed(1)} · ${ratingStats.count} ${ratingStats.count === 1 ? "review" : "reviews"}`
            : "Reviews"}
        </h2>
        <PublicReviews landlordId={landlord._id} />
      </section>
    </>
  );
}
