"use client";

import Link from "next/link";
import { useQuery, usePaginatedQuery } from "convex/react";
import { Building2, CalendarDays, Clock, Languages, Loader2, MapPin, MessageSquare, Star, UserX } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ListingCard, ListingCardSkeleton, type ListingCardData } from "@/components/listing-card";
import { ReviewCard } from "@/components/review-card";
import { LandlordBadges } from "@/components/landlord-badges";
import { Reveal } from "@/components/motion";
import { fmtDay } from "@/components/bookings/format";
import { initials } from "@/components/user-menu";
import { cn } from "@/lib/utils";

export interface HostProfileData {
  _id: string;
  name: string;
  avatar?: string | null;
  city?: string;
  state?: string;
  occupation?: string;
  bio?: string;
  role: "tenant" | "landlord" | "admin";
  createdAt: number;
  phoneVerified: boolean;
  identityVerified: boolean;
  linkedinVerified: boolean;
  responseRate?: number;
  responseTimeHours?: number;
  languages: string[];
  activeListingCount: number;
  reviewCount: number;
  reviewAvg: number | null;
}

export interface HostReview {
  _id: string;
  rating: number;
  comment: string;
  createdAt: number;
  verifiedStay: boolean;
  hostResponse?: string;
  hostResponseAt?: number;
  reviewer: { name: string; avatar?: string | null } | null;
  listing: { title: string } | null;
}

export function responseTimeLabel(hours: number): string {
  if (hours <= 1) return "within an hour";
  if (hours <= 6) return "within a few hours";
  if (hours <= 24) return "within a day";
  return "in a few days or more";
}

const SIZES = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";

function Stat({ icon: Icon, label, value }: { icon: typeof Star; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-lg font-semibold leading-tight text-foreground">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

function EmptyBlock({ icon: Icon, text, action }: { icon: typeof Star; text: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <p className="mt-3 text-sm text-muted-foreground">{text}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** Presentational host profile. `listings`/`reviews` undefined = loading. */
export function HostProfileView({
  host,
  listings,
  reviews,
  canLoadMoreReviews = false,
  loadingMoreReviews = false,
  onLoadMoreReviews,
}: {
  host: HostProfileData;
  listings: ListingCardData[] | undefined;
  reviews: HostReview[] | undefined;
  canLoadMoreReviews?: boolean;
  loadingMoreReviews?: boolean;
  onLoadMoreReviews?: () => void;
}) {
  const place = [host.city, host.state].filter(Boolean).join(", ");
  const firstName = host.name.split(" ")[0] || host.name;
  const hasResponse = host.responseRate !== undefined;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <ol className="flex min-w-0 items-center gap-1.5">
          <li>
            <Link href="/" className="link-underline hover:text-foreground">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href="/search" className="link-underline hover:text-foreground">
              Search
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="min-w-0 truncate font-medium text-foreground">
            {host.name}
          </li>
        </ol>
      </nav>

      <section aria-labelledby="host-name" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <Avatar className="h-20 w-20 shrink-0 border border-border sm:h-24 sm:w-24">
              {host.avatar ? <AvatarImage src={host.avatar} alt="" /> : null}
              <AvatarFallback className="bg-primary text-xl font-semibold text-primary-foreground">{initials(host.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-muted-foreground">Host</p>
              <h1 id="host-name" className="mt-0.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {host.name}
              </h1>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                {place ? (
                  <li className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4" aria-hidden />
                    {place}
                  </li>
                ) : null}
                <li className="flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4" aria-hidden />
                  Member since {fmtDay(host.createdAt, "MMMM yyyy")}
                </li>
                {host.languages.length ? (
                  <li className="flex items-center gap-1.5">
                    <Languages className="h-4 w-4" aria-hidden />
                    Speaks {host.languages.join(", ")}
                  </li>
                ) : null}
              </ul>
              <LandlordBadges
                className="mt-4"
                identityVerified={host.identityVerified}
                phoneVerified={host.phoneVerified}
                linkedinVerified={host.linkedinVerified}
                responseRate={host.responseRate}
                responseTimeHours={host.responseTimeHours}
                reviewAvg={host.reviewAvg}
                reviewCount={host.reviewCount}
              />
            </div>
          </div>
          {host.bio || host.occupation ? (
            <div className="mt-6 border-t border-border pt-6">
              <h2 className="text-[15px] font-semibold text-foreground">About {firstName}</h2>
              {host.occupation ? <p className="mt-1 text-sm text-muted-foreground">{host.occupation}</p> : null}
              {host.bio ? <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{host.bio}</p> : null}
            </div>
          ) : null}
        </div>

        <aside aria-label="Host stats" className="grid content-start gap-3 min-[480px]:grid-cols-2 lg:grid-cols-1">
          <Stat icon={Building2} label="Active listings" value={String(host.activeListingCount)} />
          <Stat
            icon={Star}
            label={host.reviewCount ? `${host.reviewCount} review${host.reviewCount === 1 ? "" : "s"}` : "No reviews yet"}
            value={host.reviewAvg !== null && host.reviewCount ? host.reviewAvg.toFixed(2) : "New host"}
          />
          {hasResponse ? (
            <Stat icon={MessageSquare} label="Booking requests answered" value={`${Math.round((host.responseRate ?? 0) * 100)}%`} />
          ) : null}
          {host.responseTimeHours !== undefined ? (
            <Stat icon={Clock} label="Typical response time" value={(() => { const t = responseTimeLabel(host.responseTimeHours); return t[0].toUpperCase() + t.slice(1); })()} />
          ) : null}
          {!hasResponse ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-3 text-xs text-muted-foreground">
              Response stats appear after this host answers their first booking requests.
            </p>
          ) : null}
        </aside>
      </section>

      <section aria-labelledby="host-listings">
        <h2 id="host-listings" className="text-xl font-semibold tracking-tight text-foreground">
          {firstName}&apos;s homes
        </h2>
        {listings === undefined ? (
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading homes">
            {Array.from({ length: 3 }).map((_, i) => (
              <ListingCardSkeleton key={i} />
            ))}
          </div>
        ) : listings.length === 0 ? (
          <div className="mt-5">
            <EmptyBlock
              icon={Building2}
              text={`${firstName} has no homes listed right now.`}
              action={
                <Button asChild className="press">
                  <Link href="/search">Search other homes</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <ul className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((l, i) => (
              <Reveal as="li" key={l._id} index={i % 3}>
                <ListingCard listing={l} sizes={SIZES} />
              </Reveal>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="host-reviews">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="host-reviews" className="text-xl font-semibold tracking-tight text-foreground">
            Reviews
          </h2>
          {host.reviewCount ? (
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <Star className="h-4 w-4 fill-current text-warning" aria-hidden />
              <span>
                {host.reviewAvg?.toFixed(2)} · {host.reviewCount} review{host.reviewCount === 1 ? "" : "s"}
              </span>
            </p>
          ) : null}
        </div>
        {reviews === undefined ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2" aria-busy="true" aria-label="Loading reviews">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-border bg-card p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
                <Skeleton className="mt-4 h-3.5 w-full" />
                <Skeleton className="mt-2 h-3.5 w-4/5" />
              </div>
            ))}
          </div>
        ) : reviews.length === 0 ? (
          <div className="mt-5">
            <EmptyBlock icon={Star} text={`${firstName} has no reviews yet. Reviews appear after completed stays.`} />
          </div>
        ) : (
          <>
            <ul className="mt-5 grid gap-4 md:grid-cols-2">
              {reviews.map((r, i) => (
                <Reveal as="li" key={r._id} index={i % 2}>
                  <ReviewCard
                    className="h-full"
                    rating={r.rating}
                    comment={r.comment}
                    reviewerName={r.reviewer?.name ?? "Former guest"}
                    reviewerAvatar={r.reviewer?.avatar}
                    createdAt={r.createdAt}
                    verifiedStay={r.verifiedStay}
                    listingTitle={r.listing?.title}
                    hostResponse={r.hostResponse}
                    hostResponseAt={r.hostResponseAt}
                    hostName={firstName}
                  />
                </Reveal>
              ))}
            </ul>
            {canLoadMoreReviews ? (
              <div className="mt-6 flex justify-center">
                <Button variant="outline" onClick={onLoadMoreReviews} disabled={loadingMoreReviews} className="press min-h-11">
                  {loadingMoreReviews ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
                  Show more reviews
                </Button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

/** Same geometry as HostProfileView, for the first load. */
export function HostProfileSkeleton() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:px-8" aria-busy="true" aria-label="Loading host profile">
      <Skeleton className="h-4 w-48" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row">
            <Skeleton className="h-20 w-20 rounded-full sm:h-24 sm:w-24" />
            <div className="flex-1 space-y-3">
              <Skeleton className="h-3.5 w-12" />
              <Skeleton className="h-8 w-56" />
              <Skeleton className="h-4 w-72 max-w-full" />
              <div className="flex gap-2">
                <Skeleton className="h-7 w-24 rounded-full" />
                <Skeleton className="h-7 w-28 rounded-full" />
              </div>
            </div>
          </div>
        </div>
        <div className="grid content-start gap-3 min-[480px]:grid-cols-2 lg:grid-cols-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[74px] rounded-xl" />
          ))}
        </div>
      </div>
      <div>
        <Skeleton className="h-6 w-40" />
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <ListingCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Profile unavailable: unknown id, suspended user, or a guest with no public listings. */
export function HostNotFound({ className }: { className?: string }) {
  return (
    <div className={cn("mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center", className)}>
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-primary">
        <UserX className="h-6 w-6" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-foreground">Host not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">This profile does not exist or is no longer public.</p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button asChild className="press">
          <Link href="/search">Search homes</Link>
        </Button>
        <Button asChild variant="outline" className="press">
          <Link href="/">Go home</Link>
        </Button>
      </div>
    </div>
  );
}

/** Connected: users.getPublicProfile + listings.byLandlordPublic + reviews.byHost. */
export function HostProfile({ id }: { id: string }) {
  const hostId = id as Id<"users">;
  const host = useQuery(api.users.getPublicProfile, { userId: hostId });
  const show = host && !(host.role === "tenant" && host.activeListingCount === 0);
  const listings = useQuery(api.listings.byLandlordPublic, show ? { landlordId: hostId } : "skip");
  const { results, status, loadMore } = usePaginatedQuery(api.reviews.byHost, show ? { hostId } : "skip", { initialNumItems: 6 });

  if (host === undefined) return <HostProfileSkeleton />;
  if (!show || !host) return <HostNotFound />;

  return (
    <HostProfileView
      host={host}
      listings={listings}
      reviews={status === "LoadingFirstPage" ? undefined : results}
      canLoadMoreReviews={status === "CanLoadMore" || status === "LoadingMore"}
      loadingMoreReviews={status === "LoadingMore"}
      onLoadMoreReviews={() => loadMore(6)}
    />
  );
}
