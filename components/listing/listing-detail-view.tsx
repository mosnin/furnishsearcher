"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Flag, Heart, Lock, MapPin, MessageSquare, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { PhotoGallery } from "@/components/photo-gallery";
import { AvailabilityCalendar, type CalendarBlock } from "@/components/availability-calendar";
import { BookingRequestCard } from "@/components/booking/booking-request-card";
import { ReviewCard } from "@/components/review-card";
import { MuxVideo } from "@/components/video/mux-player";
import { Reveal } from "@/components/motion";
import {
  Amenities,
  CancellationPolicy,
  Description,
  HostCard,
  KeyFacts,
  ReviewSummary,
  Section,
  StayTerms,
  TagsGrouped,
} from "./listing-sections";
import { ShareButton } from "./share-button";
import type { DayRange } from "./dates";
import type { ListingDetail, ListingReview } from "./types";
import { stateName } from "@/lib/taxonomy";
import { cn, formatPrice } from "@/lib/utils";

export interface ListingDetailViewProps {
  listing: ListingDetail;
  /** Everything not bookable (availability blocks + confirmed stays). */
  blocked: DayRange[];
  calendarBlocks: CalendarBlock[];
  bookedRanges: DayRange[];
  reviews: ListingReview[];
  reviewsStatus: "loading" | "more" | "done";
  onLoadMoreReviews?: () => void;
  isSignedIn: boolean;
  saved: boolean;
  onToggleSave: () => void;
  onMessageHost: () => void;
  onReport: () => void;
  currentHref: string;
}

export function ListingDetailView({
  listing: l,
  blocked,
  calendarBlocks,
  bookedRanges,
  reviews,
  reviewsStatus,
  onLoadMoreReviews,
  isSignedIn,
  saved,
  onToggleSave,
  onMessageHost,
  onReport,
  currentHref,
}: ListingDetailViewProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const isOwner = l.viewer.isOwner;
  const cityHref = `/search?city=${encodeURIComponent(l.city)}&state=${encodeURIComponent(l.state)}`;
  const stateLabel = stateName(l.state) || l.state;

  const booking = (bare: boolean) => (
    <BookingRequestCard
      listing={l}
      blocked={blocked}
      viewer={{ isOwner, isSignedIn }}
      redirectHref={currentHref}
      bare={bare}
    />
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
      {l.status !== "active" && (
        <div className="mb-4 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-foreground" role="status">
          This listing is <span className="font-semibold">{l.status}</span> and only visible to you{l.viewer.isAdmin && !isOwner ? " and other admins" : ""}.
        </div>
      )}

      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href="/search" className="hover:text-foreground hover:underline">
              Search
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="h-3.5 w-3.5" />
          </li>
          <li>
            <Link href={cityHref} className="hover:text-foreground hover:underline">
              {l.city}, {l.state}
            </Link>
          </li>
        </ol>
      </nav>

      <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{l.title}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {l.ratingCount > 0 && l.ratingAvg ? (
              <a href="#reviews" className="inline-flex items-center gap-1 font-medium text-foreground hover:underline">
                <Star className="h-4 w-4 fill-warning text-warning" aria-hidden="true" />
                {l.ratingAvg.toFixed(1)} · {l.ratingCount} review{l.ratingCount === 1 ? "" : "s"}
              </a>
            ) : (
              <span>No reviews yet</span>
            )}
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {l.city}, {stateLabel}
            </span>
            {l.featured && <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">Featured</span>}
          </p>
        </div>
        <div className="-ml-3 flex items-center gap-1 sm:ml-0">
          <ShareButton title={l.title} />
          {!isOwner && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleSave}
              aria-pressed={saved}
              data-active={saved}
              className="pop press h-10 gap-1.5 px-3"
            >
              <Heart className={cn("h-4 w-4", saved && "fill-destructive text-destructive")} aria-hidden="true" />
              {saved ? "Saved" : "Save"}
            </Button>
          )}
        </div>
      </header>

      <PhotoGallery photos={l.photos} title={l.title} />

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <div className="pb-6">
            <h2 className="text-lg font-semibold text-foreground">
              {l.propertyType} in {l.city}
            </h2>
            <p className="mb-5 text-sm text-muted-foreground">
              {formatPrice(l.price)}/month{l.minStay ? ` · ${l.minStay}+ month stays` : ""}
            </p>
            <KeyFacts l={l} />
          </div>

          <Section id="about" title="About this home">
            <Description text={l.description} />
          </Section>

          {l.video && (
            <Section id="video" title="Video tour">
              <MuxVideo playbackId={l.video.playbackId} title={l.title} aspectRatio={l.video.aspectRatio} durationSec={l.video.durationSec} />
            </Section>
          )}

          {l.tags.length > 0 && (
            <Section id="highlights" title="Highlights">
              <TagsGrouped tags={l.tags} />
            </Section>
          )}

          <Section id="amenities" title="Amenities">
            <Amenities amenities={l.amenities} />
          </Section>

          <Section id="location" title="Location">
            {l.viewer.canSeeAddress && l.address ? (
              <div className="space-y-3 text-sm">
                <p className="font-medium text-foreground">
                  {l.address}, {l.city}, {l.state} {l.zip}
                </p>
                {l.checkInInstructions && (
                  <div className="rounded-lg bg-secondary p-4">
                    <p className="mb-1 font-semibold text-foreground">Check-in instructions</p>
                    <p className="whitespace-pre-line text-foreground/90">{l.checkInInstructions}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 text-sm">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <p className="text-foreground">
                  {l.city}, {stateLabel}
                  {l.zip ? ` ${l.zip}` : ""}.{" "}
                  <span className="text-muted-foreground">The exact address is shared once your booking is confirmed.</span>
                </p>
              </div>
            )}
          </Section>

          <Section id="availability" title="Availability">
            <AvailabilityCalendar blocks={calendarBlocks} bookedRanges={bookedRanges} availableFrom={l.availableFrom} />
          </Section>

          <Section id="terms" title="Stay terms">
            <StayTerms t={l} />
          </Section>

          {l.houseRules && (
            <Section id="rules" title="House rules">
              <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">{l.houseRules}</p>
            </Section>
          )}

          <Section id="cancellation" title="Cancellation policy">
            <CancellationPolicy policy={l.cancellationPolicy} />
          </Section>

          <Section id="reviews" title="Reviews">
            {reviewsStatus === "loading" && reviews.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                <span className="text-shimmer">Loading reviews…</span>
              </p>
            ) : reviews.length === 0 ? (
              <div className="flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-10 text-center">
                <MessageSquare className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                <p className="mt-2 text-sm text-muted-foreground">No reviews yet. Reviews come only from guests who completed a stay.</p>
              </div>
            ) : (
              <>
                <ReviewSummary ratingAvg={l.ratingAvg} ratingCount={l.ratingCount} reviews={reviews} />
                <ul className="mt-6 grid gap-4 md:grid-cols-2">
                  {reviews.map((r, i) => (
                    <Reveal as="li" key={r._id} index={i % 6}>
                      <ReviewCard
                        rating={r.rating}
                        comment={r.comment}
                        reviewerName={r.reviewer?.name ?? "Guest"}
                        reviewerAvatar={r.reviewer?.avatar}
                        createdAt={r.createdAt}
                        verifiedStay={r.verifiedStay}
                        hostResponse={r.hostResponse}
                        hostResponseAt={r.hostResponseAt}
                        hostName={l.host?.name}
                        className="h-full"
                      />
                    </Reveal>
                  ))}
                </ul>
                {reviewsStatus === "more" && onLoadMoreReviews && (
                  <Button variant="outline" onClick={onLoadMoreReviews} className="press mt-6">
                    Show more reviews
                  </Button>
                )}
              </>
            )}
          </Section>

          {l.host && (
            <Section id="host" title="Your host">
              <HostCard host={l.host} onMessage={onMessageHost} canMessage={!isOwner} />
            </Section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
            <Link href={cityHref} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
              More homes in {l.city}
            </Link>
            {!isOwner && (
              <Button type="button" variant="ghost" size="sm" onClick={onReport} className="h-10 gap-1.5 text-muted-foreground">
                <Flag className="h-4 w-4" aria-hidden="true" />
                Report this listing
              </Button>
            )}
          </div>
        </div>

        <aside className="hidden lg:block" aria-label="Booking">
          <div className="sticky top-24">{booking(false)}</div>
        </aside>
      </div>

      {/* Phone/tablet: bottom bar + booking sheet */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85 lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          <div>
            <p className="text-base font-semibold text-foreground">
              {formatPrice(l.price)}
              <span className="text-sm font-normal text-muted-foreground"> /month</span>
            </p>
            {l.minStay ? <p className="text-xs text-muted-foreground">{l.minStay}+ month stay</p> : null}
          </div>
          <Button size="lg" onClick={() => setSheetOpen(true)} className="press h-12 px-6">
            {isOwner ? "Manage" : "Request"}
          </Button>
        </div>
      </div>
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-2xl px-4 pb-8 pt-6 sm:px-6">
          <SheetHeader className="mb-2 text-left">
            <SheetTitle>{isOwner ? "Your listing" : "Request to book"}</SheetTitle>
            <SheetDescription className="line-clamp-1">{l.title}</SheetDescription>
          </SheetHeader>
          {booking(true)}
        </SheetContent>
      </Sheet>
    </div>
  );
}
