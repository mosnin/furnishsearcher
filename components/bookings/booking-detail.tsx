"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { ArrowLeft, CalendarDays, KeyRound, Lock, MapPin, MessageSquare, PawPrint, Receipt, ScrollText, Users } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ReviewDialog } from "@/components/reviews/review-dialog";
import { fmtDay, fmtRange, nextStep, stayLength } from "./format";
import { ListingThumb } from "./media";
import { StatusBadge } from "./status-badge";
import { StatusTimeline } from "./status-timeline";
import { PriceBreakdown } from "./price-breakdown";
import { PartySummary } from "./party-summary";
import { ExpiresCountdown } from "./countdown";
import { BookingActionBar } from "./booking-action-bar";
import { useBookingActions } from "./use-booking-actions";
import { EmptyState } from "./empty-state";
import type { BookingLite, PublicUserLite } from "./types";

export interface BookingDetailData extends BookingLite {
  myRole: "guest" | "host" | "admin";
  address: { address: string; city: string; state: string; zip: string } | null;
  checkInInstructions: string | null;
  houseRules: string | null;
  cancellationPolicy: "flexible" | "moderate" | "strict" | null;
  otherUser: PublicUserLite | null;
}

const POLICY_LABEL = { flexible: "Flexible", moderate: "Moderate", strict: "Strict" } as const;

function Section({ title, icon: Icon, children, className }: { title: string; icon: typeof MapPin; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5", className)}>
      <h2 className="mb-3 flex items-center gap-2 text-[15px] font-semibold text-foreground">
        <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Full booking view for either side. `actions` is the action bar (connected or fixture). */
export function BookingDetailView({ booking: b, actions }: { booking: BookingDetailData; actions?: ReactNode }) {
  const role = b.myRole;
  const backHref = role === "host" ? "/dashboard/reservations" : role === "guest" ? "/dashboard/trips" : "/dashboard/admin/bookings";
  const backLabel = role === "host" ? "Reservations" : role === "guest" ? "Trips" : "All bookings";
  const step = nextStep(b.status, role);
  const pending = b.status === "requested" || b.status === "offered" || b.status === "accepted";
  const otherLabel = role === "guest" ? "Your host" : role === "host" ? "Your guest" : "Guest";
  const other = role === "admin" ? b.guest ?? null : b.otherUser;
  const reason = b.status === "declined" ? b.declineReason : b.status === "cancelled" ? b.cancelReason : undefined;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <Link href={backHref} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:min-h-0">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {backLabel}
      </Link>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={b.status} />
            {pending && b.expiresAt ? <ExpiresCountdown expiresAt={b.expiresAt} /> : null}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">{fmtRange(b.checkIn, b.checkOut)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{b.listing?.title ?? "Listing no longer available"}</p>
          {step && <p className="mt-2 text-sm text-foreground">{step}</p>}
          {reason && (
            <p className="mt-2 rounded-lg bg-muted/70 p-3 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{b.status === "declined" ? "Host's reason: " : `Cancelled by ${b.cancelledBy ?? "a participant"}: `}</span>
              {reason}
            </p>
          )}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </header>

      <div className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-6">
        <StatusTimeline booking={b} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div>
            {b.listing ? (
              <Link href={`/listings/${b.listing._id}`} className="lift group flex overflow-hidden rounded-xl border border-border bg-card shadow-sm">
                <ListingThumb src={b.listing.photo} alt="" sizes="(min-width: 640px) 192px, 128px" zoom className="w-32 shrink-0 sm:w-48" />
                <div className="min-w-0 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{b.listing.propertyType ?? "Listing"}</p>
                  <p className="mt-0.5 line-clamp-2 text-[15px] font-semibold text-foreground">{b.listing.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {b.listing.city}, {b.listing.state}
                  </p>
                </div>
              </Link>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-card p-4 text-sm text-muted-foreground">This listing has been removed.</div>
            )}
          </div>

          <div>
            <Section title="Stay details" icon={CalendarDays}>
              <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Check-in</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{fmtDay(b.checkIn, "EEE, MMM d, yyyy")}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Check-out</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{fmtDay(b.checkOut, "EEE, MMM d, yyyy")}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Length</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{stayLength(b.checkIn, b.checkOut)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Guests</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
                    <Users className="h-4 w-4 text-muted-foreground" aria-hidden />
                    {b.guests}
                    {b.pets && (
                      <span className="inline-flex items-center gap-1 font-normal text-muted-foreground">
                        <PawPrint className="h-3.5 w-3.5" aria-hidden /> pets
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
              {(b.message || b.hostNote) && (
                <div className="mt-4 space-y-3 border-t border-border pt-4">
                  {b.message && (
                    <div>
                      <p className="text-xs text-muted-foreground">{b.respondedAt === b.createdAt ? (role === "host" ? "Your offer message" : "Host's offer message") : role === "guest" ? "Your message" : "Guest's message"}</p>
                      <p className="mt-1 whitespace-pre-line break-words text-sm text-foreground">{b.message}</p>
                    </div>
                  )}
                  {b.hostNote && (
                    <div>
                      <p className="text-xs text-muted-foreground">{role === "host" ? "Your note" : "Host's note"}</p>
                      <p className="mt-1 whitespace-pre-line break-words text-sm text-foreground">{b.hostNote}</p>
                    </div>
                  )}
                </div>
              )}
            </Section>
          </div>

          <div>
            <Section title="Address and check-in" icon={KeyRound}>
              {b.address ? (
                <div className="space-y-3 text-sm">
                  <p className="flex items-start gap-2 text-foreground">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span>
                      {b.address.address}
                      <br />
                      {b.address.city}, {b.address.state} {b.address.zip}
                    </span>
                  </p>
                  {b.checkInInstructions ? (
                    <p className="whitespace-pre-line break-words rounded-lg bg-muted/60 p-3 text-foreground">{b.checkInInstructions}</p>
                  ) : (
                    <p className="text-muted-foreground">The host hasn&apos;t added check-in instructions yet. Message them to coordinate.</p>
                  )}
                </div>
              ) : (
                <p className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  The exact address and check-in instructions unlock once the booking is confirmed.
                </p>
              )}
            </Section>
          </div>

          {(b.houseRules || b.cancellationPolicy) && (
            <div>
              <Section title="Policies" icon={ScrollText}>
                <div className="space-y-4 text-sm">
                  {b.cancellationPolicy && (
                    <div>
                      <p className="font-medium text-foreground">{POLICY_LABEL[b.cancellationPolicy]} cancellation policy</p>
                      <Link href="/cancellation-policy" className="mt-0.5 inline-block text-primary underline underline-offset-4">
                        How {POLICY_LABEL[b.cancellationPolicy].toLowerCase()} cancellations work
                      </Link>
                    </div>
                  )}
                  {b.houseRules && (
                    <div>
                      <p className="font-medium text-foreground">House rules</p>
                      <p className="mt-1 whitespace-pre-line break-words text-muted-foreground">{b.houseRules}</p>
                    </div>
                  )}
                </div>
              </Section>
            </div>
          )}
        </div>

        <aside className="space-y-6">
          <div>
            <Section title="Price" icon={Receipt}>
              <PriceBreakdown booking={b} />
            </Section>
          </div>
          <div>
            <section className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
              <PartySummary user={other} label={otherLabel} />
              <div className="mt-4 flex flex-col gap-2">
                {b.conversationId && (
                  <Link
                    href={`/dashboard/messages?conv=${b.conversationId}`}
                    className="press inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-input bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent sm:min-h-10"
                  >
                    <MessageSquare className="h-4 w-4" aria-hidden />
                    Message {other?.name ?? ""}
                  </Link>
                )}
                {role === "guest" && other && (
                  <Link href={`/landlords/${other._id}`} className="inline-flex min-h-11 items-center justify-center text-sm font-medium text-primary underline-offset-4 hover:underline sm:min-h-9">
                    View host profile
                  </Link>
                )}
              </div>
            </section>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function BookingDetailSkeleton() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8" aria-busy="true" aria-label="Loading booking">
      <Skeleton className="h-4 w-24" />
      <div className="space-y-2">
        <Skeleton className="h-6 w-28 rounded-full" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-56" />
      </div>
      <Skeleton className="h-24 w-full rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
        <div className="space-y-6">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/** Connected: api.bookings.getById with server-driven actions. */
export function BookingDetail({ bookingId }: { bookingId: string }) {
  const booking = useQuery(api.bookings.getById, { bookingId: bookingId as Id<"bookings"> });
  const run = useBookingActions(bookingId);
  const [reviewOpen, setReviewOpen] = useState(false);

  if (booking === undefined) return <BookingDetailSkeleton />;
  if (booking === null) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <EmptyState
          icon={CalendarDays}
          title="Booking not found"
          description="It may belong to another account, or the link is out of date."
          action={
            <Link href="/dashboard" className="press inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90">
              Go to dashboard
            </Link>
          }
        />
      </div>
    );
  }

  const role = booking.myRole as BookingDetailData["myRole"];
  const reviewRole = role === "host" ? "host" : "guest";
  return (
    <>
      <BookingDetailView
        booking={{ ...booking, myRole: role }}
        actions={<BookingActionBar actions={booking.actions} role={role} run={run} onReview={role !== "admin" ? () => setReviewOpen(true) : undefined} />}
      />
      {role !== "admin" && (
        <ReviewDialog
          bookingId={booking._id}
          role={reviewRole}
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          listingTitle={booking.listing?.title}
          otherName={booking.otherUser?.name}
        />
      )}
    </>
  );
}
