"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { CalendarDays, ChevronLeft, ChevronRight, Loader2, Minus, PawPrint, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { MonthCalendar, type DayState } from "@/components/listing/month-calendar";
import {
  DAY_MS,
  addMonthsUtc,
  estimateStay,
  formatUtc,
  isBlocked,
  monthStartUtc,
  nextBlockedStart,
  stayMonths,
  todayUtc,
  type DayRange,
} from "@/components/listing/dates";
import { errorMessage } from "@/lib/errors";
import { cn, formatPrice } from "@/lib/utils";

export interface BookingListing {
  _id: string;
  title: string;
  price: number;
  minStay: number;
  maxStay?: number;
  availableFrom: number;
  maxGuests?: number;
  petFriendly?: boolean;
  cleaningFee?: number;
  securityDeposit?: number;
}

export interface BookingRequestCardProps {
  listing: BookingListing;
  /** Booked + unavailable ranges (UTC days, end exclusive). */
  blocked: readonly DayRange[];
  viewer: { isOwner: boolean; isSignedIn: boolean };
  /** Where sign-in should return to. */
  redirectHref?: string;
  /** Rendered inside a bottom sheet (no card chrome). */
  bare?: boolean;
  className?: string;
}

const MIN_MESSAGE = 20;
const EPS = 1e-6;
/** Mirrors the server's MAX_LEAD_DAYS (bookings.request rejects check-ins further out). */
const MAX_LEAD_DAYS = 2 * 366;

export function BookingRequestCard({ listing, blocked, viewer, redirectHref, bare = false, className }: BookingRequestCardProps) {
  const router = useRouter();
  const request = useMutation(api.bookings.request);
  const uid = useId();
  const today = todayUtc();
  const earliest = Math.max(today, listing.availableFrom ? Math.floor(listing.availableFrom / DAY_MS) * DAY_MS : today);
  const minStay = Math.max(0, listing.minStay || 0);
  const maxStay = listing.maxStay && listing.maxStay > 0 ? listing.maxStay : undefined;
  const maxGuests = listing.maxGuests && listing.maxGuests > 0 ? Math.min(20, listing.maxGuests) : 20;

  const [checkIn, setCheckIn] = useState<number | null>(null);
  const [checkOut, setCheckOut] = useState<number | null>(null);
  const [picking, setPicking] = useState<"in" | "out" | null>(null);
  const [monthOffset, setMonthOffset] = useState(0);
  const [guests, setGuests] = useState(1);
  const [pets, setPets] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);

  const canCheckIn = (day: number) => {
    if (day < earliest || day > today + MAX_LEAD_DAYS * DAY_MS || isBlocked(day, blocked)) return false;
    const next = nextBlockedStart(day, blocked);
    // Leave room for the minimum stay before the next blocked period (check-out may land on it).
    return next === null || stayMonths(day, next) + EPS >= minStay;
  };
  const canCheckOut = (day: number) => {
    if (checkIn === null || day <= checkIn) return false;
    const months = stayMonths(checkIn, day);
    if (minStay > 0 && months + EPS < minStay) return false;
    if (maxStay && months - EPS > maxStay) return false;
    const next = nextBlockedStart(checkIn, blocked);
    return next === null || day <= next;
  };

  const lengthOptions = useMemo(() => {
    if (checkIn === null) return [];
    return [1, 2, 3, 4, 6, 9, 12]
      .filter((n) => n >= minStay && (!maxStay || n <= maxStay))
      .map((n) => ({ n, out: addMonthsUtc(checkIn, n) }))
      .filter(({ out }) => canCheckOut(out))
      .slice(0, 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkIn, minStay, maxStay, blocked]);

  const openPicker = (which: "in" | "out") => {
    setPicking((p) => (p === which ? null : which));
    const anchor = which === "out" && checkIn !== null ? addMonthsUtc(checkIn, Math.max(1, Math.ceil(minStay))) : (checkIn ?? earliest);
    setMonthOffset(Math.max(0, monthDiff(monthStartUtc(earliest), monthStartUtc(anchor))));
  };

  const pickDay = (day: number) => {
    if (picking === "in") {
      setCheckIn(day);
      if (checkOut !== null && (checkOut <= day || !stillValidOut(day, checkOut))) setCheckOut(null);
      setPicking("out");
      setMonthOffset(Math.max(0, monthDiff(monthStartUtc(earliest), monthStartUtc(addMonthsUtc(day, Math.max(1, Math.ceil(minStay)))))));
    } else if (picking === "out") {
      setCheckOut(day);
      setPicking(null);
    }
  };

  const stillValidOut = (inDay: number, outDay: number) => {
    const months = stayMonths(inDay, outDay);
    if (minStay > 0 && months + EPS < minStay) return false;
    if (maxStay && months - EPS > maxStay) return false;
    const next = nextBlockedStart(inDay, blocked);
    return next === null || outDay <= next;
  };

  const getDayState = (day: number): DayState => {
    const status = isBlocked(day, blocked) ? "unavailable" : null;
    const disabled = picking === "out" ? !canCheckOut(day) : !canCheckIn(day);
    let selected: DayState["selected"] = null;
    if (checkIn !== null && checkOut !== null && day >= checkIn && day <= checkOut) {
      selected = day === checkIn ? "start" : day === checkOut ? "end" : "middle";
    } else if (checkIn !== null && day === checkIn) selected = "single";
    return { status, disabled, selected, today: day === today };
  };

  const estimate = checkIn !== null && checkOut !== null ? estimateStay(listing.price, checkIn, checkOut, listing.cleaningFee ?? 0) : null;
  const msgOk = message.trim().length >= MIN_MESSAGE;
  const ready = checkIn !== null && checkOut !== null && msgOk && guests >= 1 && guests <= maxGuests;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!viewer.isSignedIn) {
      router.push(`/sign-in?redirect_url=${encodeURIComponent(redirectHref ?? `/listings/${listing._id}`)}`);
      return;
    }
    if (checkIn === null || checkOut === null) {
      setPicking(checkIn === null ? "in" : "out");
      toast.error("Choose your check-in and check-out dates.");
      return;
    }
    if (!msgOk) {
      toast.error(`Add a short message to the host (at least ${MIN_MESSAGE} characters).`);
      return;
    }
    setBusy(true);
    try {
      const bookingId = await request({
        listingId: listing._id as Id<"listings">,
        checkIn,
        checkOut,
        guests,
        pets: listing.petFriendly ? pets : false,
        message: message.trim(),
      });
      toast.success("Request sent", { description: "The host has 48 hours to respond." });
      router.push(`/dashboard/bookings/${bookingId}`);
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  if (viewer.isOwner) {
    return (
      <div className={cn(!bare && "rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6", className)}>
        <p className="text-2xl font-semibold text-foreground">
          {formatPrice(listing.price)}
          <span className="text-base font-normal text-muted-foreground"> /month</span>
        </p>
        <p className="mt-2 text-sm text-muted-foreground">This is your listing. Guests see a booking form here.</p>
        <div className="mt-5 grid gap-2">
          <Button asChild className="press">
            <Link href={`/dashboard/landlord/listings/${listing._id}/edit`}>
              <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
              Edit listing
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/dashboard/landlord/listings/${listing._id}/availability`}>Manage availability</Link>
          </Button>
        </div>
      </div>
    );
  }

  const monthShown = addMonthsUtc(monthStartUtc(earliest), monthOffset);

  return (
    <form onSubmit={submit} className={cn(!bare && "rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6", className)} noValidate>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-2xl font-semibold text-foreground">
          {formatPrice(listing.price)}
          <span className="text-base font-normal text-muted-foreground"> /month</span>
        </p>
        {minStay > 0 && <p className="text-xs text-muted-foreground">{minStay}+ month stay</p>}
      </div>

      {/* Dates */}
      <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-xl border border-border">
        {(["in", "out"] as const).map((which) => {
          const value = which === "in" ? checkIn : checkOut;
          return (
            <button
              key={which}
              type="button"
              onClick={() => openPicker(which)}
              disabled={which === "out" && checkIn === null}
              aria-expanded={picking === which}
              aria-controls={`${uid}-cal`}
              className={cn(
                "flex min-h-14 flex-col items-start justify-center px-3 py-2 text-left transition-colors duration-fast",
                "focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60",
                which === "out" && "border-l border-border",
                picking === which ? "bg-secondary" : "hover:bg-secondary/60"
              )}
            >
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {which === "in" ? "Check-in" : "Check-out"}
              </span>
              <span className={cn("text-sm", value ? "font-medium text-foreground" : "text-muted-foreground")}>
                {value ? formatUtc(value) : "Add date"}
              </span>
            </button>
          );
        })}
      </div>
      {touched && (checkIn === null || checkOut === null) && !picking && (
        <p className="mt-1.5 text-xs text-destructive">Choose both dates.</p>
      )}

      {picking && (
        <div id={`${uid}-cal`} className="mt-3 rounded-xl border border-border p-3">
          <div className="mb-1 flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="press h-10 w-10"
              onClick={() => setMonthOffset((o) => Math.max(0, o - 1))}
              disabled={monthOffset === 0}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <p className="text-xs text-muted-foreground">{picking === "in" ? "Select check-in" : "Select check-out"}</p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="press h-10 w-10"
              onClick={() => setMonthOffset((o) => Math.min(30, o + 1))}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          <MonthCalendar month={monthShown} getDayState={getDayState} onDayClick={pickDay} />
          {picking === "out" && lengthOptions.length > 0 && (
            <div className="mt-3 border-t border-border pt-3">
              <p className="mb-2 text-xs text-muted-foreground">Quick pick</p>
              <div className="flex flex-wrap gap-1.5">
                {lengthOptions.map(({ n, out }) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setCheckOut(out);
                      setPicking(null);
                    }}
                    className="press inline-flex h-9 items-center rounded-full border border-border px-3 text-[13px] font-medium transition-colors duration-fast hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {n} month{n === 1 ? "" : "s"}
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            {minStay > 0 ? `Minimum ${minStay} month${minStay === 1 ? "" : "s"}` : "No minimum stay"}
            {maxStay ? `, maximum ${maxStay} months` : ""}
            {listing.availableFrom > today ? `. Available from ${formatUtc(listing.availableFrom)}` : ""}
          </p>
        </div>
      )}

      {/* Guests + pets */}
      <div className="mt-4 flex items-center justify-between gap-3">
        <div>
          <p id={`${uid}-guests`} className="text-sm font-medium text-foreground">
            Guests
          </p>
          {listing.maxGuests ? <p className="text-xs text-muted-foreground">Up to {listing.maxGuests}</p> : null}
        </div>
        <div className="flex items-center gap-1" role="group" aria-labelledby={`${uid}-guests`}>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="press h-11 w-11 rounded-full"
            onClick={() => setGuests((g) => Math.max(1, g - 1))}
            disabled={guests <= 1}
            aria-label="Fewer guests"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </Button>
          <output className="w-8 text-center text-sm font-medium tabular-nums" aria-live="polite">
            {guests}
          </output>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="press h-11 w-11 rounded-full"
            onClick={() => setGuests((g) => Math.min(maxGuests, g + 1))}
            disabled={guests >= maxGuests}
            aria-label="More guests"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <Label htmlFor={`${uid}-pets`} className={cn("flex items-center gap-2 text-sm font-medium", !listing.petFriendly && "text-muted-foreground")}>
          <PawPrint className="h-4 w-4" aria-hidden="true" />
          Bringing pets
          {!listing.petFriendly && <span className="text-xs font-normal">(not allowed here)</span>}
        </Label>
        <Switch id={`${uid}-pets`} checked={pets && Boolean(listing.petFriendly)} onCheckedChange={setPets} disabled={!listing.petFriendly} />
      </div>

      {/* Message */}
      <div className="mt-4 space-y-1.5">
        <Label htmlFor={`${uid}-msg`} className="text-sm font-medium">
          Message to the host
        </Label>
        <Textarea
          id={`${uid}-msg`}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={2000}
          rows={3}
          required
          aria-invalid={touched && !msgOk}
          aria-describedby={`${uid}-msg-hint`}
          placeholder="Introduce yourself and the reason for your stay (for example, a travel nurse contract at a nearby hospital)."
          className="resize-none"
        />
        <p id={`${uid}-msg-hint`} className={cn("text-xs", touched && !msgOk ? "text-destructive" : "text-muted-foreground")}>
          {msgOk ? `${message.trim().length}/2000` : `At least ${MIN_MESSAGE} characters (${message.trim().length}/${MIN_MESSAGE})`}
        </p>
      </div>

      {/* Estimate */}
      {estimate && (
        <dl className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">
              Rent, {estimate.nights} nights (prorated monthly)
            </dt>
            <dd className="tabular-nums text-foreground">{formatPrice(estimate.rent)}</dd>
          </div>
          {estimate.cleaningFee > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Cleaning fee</dt>
              <dd className="tabular-nums text-foreground">{formatPrice(estimate.cleaningFee)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3 border-t border-border pt-2 font-semibold">
            <dt>Estimated total</dt>
            <dd className="tabular-nums">{formatPrice(estimate.total)}</dd>
          </div>
          {listing.securityDeposit ? (
            <div className="flex justify-between gap-3 text-xs">
              <dt className="text-muted-foreground">Refundable security deposit (separate)</dt>
              <dd className="tabular-nums text-muted-foreground">{formatPrice(listing.securityDeposit)}</dd>
            </div>
          ) : null}
        </dl>
      )}

      <Button type="submit" size="lg" disabled={busy || (touched && !ready && viewer.isSignedIn)} className="press mt-5 h-12 w-full">
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
        {viewer.isSignedIn ? "Request to book" : "Sign in to request"}
      </Button>
      <p className="mt-2 text-center text-xs text-muted-foreground">You won&apos;t be charged. The host reviews your request first.</p>
    </form>
  );
}

function monthDiff(a: number, b: number) {
  const da = new Date(a);
  const db = new Date(b);
  return (db.getUTCFullYear() - da.getUTCFullYear()) * 12 + (db.getUTCMonth() - da.getUTCMonth());
}

export default BookingRequestCard;
