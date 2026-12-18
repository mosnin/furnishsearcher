"use client";

import { use } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PublicReviews } from "@/components/public-reviews";
import { ProfileIdentity, ProfileSkeleton } from "@/components/public-profile";
import { usePublicAuth } from "@/components/public-experience/auth-context";

export default function TravelerProfile({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params),
    openAuth = usePublicAuth(),
    { isAuthenticated, isLoading } = useConvexAuth(),
    profile = useQuery(
      api.reviews.travelerProfile,
      isAuthenticated ? { id: id as Id<"users"> } : "skip",
    );

  if (isLoading || (isAuthenticated && profile === undefined))
    return <ProfileSkeleton label="Loading traveler profile…" />;

  if (!isAuthenticated)
    return (
      <div className="w-property-state">
        <h1>Traveler profiles are private</h1>
        <p>
          Sign in to view a traveler you have a stay request or conversation
          with.
        </p>
        <button
          type="button"
          className="w-black-button"
          onClick={() => openAuth(`/travelers/${id}`)}
        >
          Log in or sign up
        </button>
      </div>
    );

  if (!profile)
    return (
      <div className="w-property-state">
        <h1>This profile is private</h1>
        <p>
          Only the traveler and owners they have contacted can see this profile.
        </p>
      </div>
    );

  const firstName = profile.name.split(/\s+/)[0];
  return (
    <>
      <ProfileIdentity
        role="Traveler"
        name={profile.name}
        photo={profile.profilePhoto}
        facts={[
          [profile.city, profile.state].filter(Boolean).join(", "),
          (profile.occupation || profile.company) &&
            `${[profile.occupation, profile.company].filter(Boolean).join(" at ")} (self-reported)`,
          profile.count > 0 &&
            `★ ${profile.average} (${profile.count} ${profile.count === 1 ? "review" : "reviews"})`,
        ]}
      />
      {profile.bio && (
        <section className="w-property-section">
          <h2>About {firstName}</h2>
          <p className="w-property-description">{profile.bio}</p>
        </section>
      )}
      {(profile.petInfo || profile.petPhoto) && (
        <section className="w-property-section">
          <h2>Pets</h2>
          {profile.petInfo && (
            <p className="w-property-description">{profile.petInfo}</p>
          )}
          {profile.petPhoto && (
            <img
              className="w-profile-pet"
              src={profile.petPhoto}
              alt={`${firstName}’s pet`}
            />
          )}
        </section>
      )}
      <section className="w-property-section" id="reviews">
        <h2>
          {profile.count
            ? `★ ${profile.average} · ${profile.count} ${profile.count === 1 ? "review" : "reviews"}`
            : "Reviews"}
        </h2>
        <p className="w-property-muted w-profile-note">
          Reviews reflect members’ experiences and are moderated before they are
          published.
        </p>
        <PublicReviews travelerId={id as Id<"users">} />
      </section>
    </>
  );
}
