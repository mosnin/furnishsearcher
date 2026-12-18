"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Bath,
  BedDouble,
  CalendarDays,
  Car,
  Check,
  Clock,
  Home,
  BadgeCheck,
  MessageCircle,
  PawPrint,
  Phone,
  ShieldCheck,
  Star,
  Users,
  Zap,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatUtc, renderTodayUtc } from "./dates";
import { TAG_BY_ID, TAG_GROUPS } from "@/lib/taxonomy";
import { SITE } from "@/lib/site";
import { cn, formatPrice } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Section shell
// ---------------------------------------------------------------------------

export function Section({ id, title, children, className, action }: { id?: string; title: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className={cn("scroll-mt-24 border-t border-border py-8", className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={id ? `${id}-title` : undefined} className="text-lg font-semibold tracking-tight text-foreground">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Key facts
// ---------------------------------------------------------------------------

export interface KeyFactsData {
  propertyType: string;
  bedrooms: number;
  bathrooms: number;
  maxGuests?: number;
  petFriendly?: boolean;
  utilitiesIncluded?: boolean;
  parkingIncluded?: boolean;
  minStay: number;
  availableFrom: number;
}

export function KeyFacts({ l }: { l: KeyFactsData }) {
  const facts: { icon: typeof Home; label: string }[] = [
    { icon: Home, label: l.propertyType },
    { icon: BedDouble, label: l.bedrooms === 0 ? "Studio" : `${l.bedrooms} bedroom${l.bedrooms === 1 ? "" : "s"}` },
    { icon: Bath, label: `${l.bathrooms} bathroom${l.bathrooms === 1 ? "" : "s"}` },
  ];
  if (l.maxGuests) facts.push({ icon: Users, label: `Up to ${l.maxGuests} guest${l.maxGuests === 1 ? "" : "s"}` });
  facts.push({ icon: CalendarDays, label: l.availableFrom > renderTodayUtc() ? `Available ${formatUtc(l.availableFrom, "MMM d")}` : "Available now" });
  if (l.minStay) facts.push({ icon: Clock, label: `${l.minStay}+ month stays` });
  if (l.petFriendly) facts.push({ icon: PawPrint, label: "Pets allowed" });
  if (l.utilitiesIncluded) facts.push({ icon: Zap, label: "Utilities included" });
  if (l.parkingIncluded) facts.push({ icon: Car, label: "Parking included" });
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      {facts.map(({ icon: Icon, label }) => (
        <li key={label} className="flex items-center gap-2.5 text-sm text-foreground">
          <Icon className="h-[18px] w-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Tags + amenities
// ---------------------------------------------------------------------------

export function TagsGrouped({ tags }: { tags: string[] }) {
  const groups = TAG_GROUPS.map((g) => ({ ...g, tags: tags.filter((t) => TAG_BY_ID[t]?.group === g.id) })).filter((g) => g.tags.length);
  if (!groups.length) return null;
  return (
    <dl className="space-y-4">
      {groups.map((g) => (
        <div key={g.id} className="sm:flex sm:gap-6">
          <dt className="mb-2 w-32 shrink-0 text-sm text-muted-foreground sm:mb-0 sm:pt-1.5">{g.label}</dt>
          <dd>
            <ul className="flex flex-wrap gap-1.5">
              {g.tags.map((t, i) => (
                <li key={t} className="chip-in" style={{ ["--i" as string]: i }}>
                  <Link
                    href={`/search?tags=${encodeURIComponent(t)}`}
                    className="press inline-flex h-8 items-center rounded-full bg-secondary px-3 text-[13px] font-medium text-secondary-foreground transition-colors duration-fast hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {TAG_BY_ID[t]?.label ?? t}
                  </Link>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Amenities({ amenities }: { amenities: string[] }) {
  const [all, setAll] = useState(false);
  if (!amenities.length) return <p className="text-sm text-muted-foreground">The host has not listed amenities yet.</p>;
  const shown = all ? amenities : amenities.slice(0, 10);
  return (
    <>
      <ul className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {shown.map((a) => (
          <li key={a} className="flex items-center gap-2.5 text-sm text-foreground">
            <Check className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            {a}
          </li>
        ))}
      </ul>
      {amenities.length > 10 && (
        <Button variant="outline" className="press mt-5" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? "Show fewer" : `Show all ${amenities.length} amenities`}
        </Button>
      )}
    </>
  );
}

export function Description({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 600;
  return (
    <div>
      <p className={cn("whitespace-pre-line text-[15px] leading-relaxed text-foreground/90", long && !open && "line-clamp-[8]")}>{text}</p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="mt-3 inline-flex h-10 items-center text-sm font-semibold text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Terms
// ---------------------------------------------------------------------------

export interface StayTermsData {
  price: number;
  minStay: number;
  maxStay?: number;
  securityDeposit?: number;
  cleaningFee?: number;
  maxGuests?: number;
  availableFrom: number;
  utilitiesIncluded?: boolean;
}

export function StayTerms({ t }: { t: StayTermsData }) {
  const rows: [string, string][] = [
    ["Monthly rent", formatPrice(t.price)],
    ["Minimum stay", t.minStay ? `${t.minStay} month${t.minStay === 1 ? "" : "s"}` : "None"],
    ["Maximum stay", t.maxStay ? `${t.maxStay} months` : "No maximum"],
    ["Security deposit", t.securityDeposit ? `${formatPrice(t.securityDeposit)} (refundable)` : "None listed"],
    ["Cleaning fee", t.cleaningFee ? `${formatPrice(t.cleaningFee)} one-time` : "None"],
    ["Utilities", t.utilitiesIncluded ? "Included in rent" : "Not included"],
    ["Guests", t.maxGuests ? `Up to ${t.maxGuests}` : "Ask the host"],
    ["Available from", t.availableFrom > renderTodayUtc() ? formatUtc(t.availableFrom) : "Now"],
  ];
  return (
    <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 border-b border-border py-2.5 text-sm">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right font-medium text-foreground">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const POLICY_LABEL = { flexible: "Flexible", moderate: "Moderate", strict: "Strict" } as const;

export function CancellationPolicy({ policy }: { policy?: "flexible" | "moderate" | "strict" }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-foreground">
        {policy ? (
          <>
            This home uses the <span className="font-semibold">{POLICY_LABEL[policy]}</span> cancellation policy.
          </>
        ) : (
          "The host has not chosen a cancellation policy. Ask them before you book."
        )}
      </p>
      <Link href="/cancellation-policy" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
        How cancellation policies work
      </Link>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Host
// ---------------------------------------------------------------------------

export interface HostCardData {
  _id: string;
  name: string;
  avatar?: string;
  createdAt?: number;
  bio?: string;
  occupation?: string;
  city?: string;
  state?: string;
  phoneVerified?: boolean;
  identityVerified?: boolean;
  linkedinVerified?: boolean;
  responseRate?: number;
  responseTimeHours?: number;
  activeListingCount?: number;
  reviewCount?: number;
  reviewAvg?: number | null;
}

export function responseTimeLabel(hours?: number) {
  if (hours === undefined || hours === null) return null;
  if (hours <= 1) return "within an hour";
  if (hours <= 4) return "within a few hours";
  if (hours <= 24) return "within a day";
  return "within a few days";
}

export function HostCard({ host, onMessage, canMessage = true }: { host: HostCardData; onMessage?: () => void; canMessage?: boolean }) {
  const since = host.createdAt ? new Date(host.createdAt).getUTCFullYear() : null;
  const badges = [
    host.identityVerified && { icon: ShieldCheck, label: "Identity verified" },
    host.phoneVerified && { icon: Phone, label: "Phone verified" },
    host.linkedinVerified && { icon: BadgeCheck, label: "LinkedIn verified" },
  ].filter(Boolean) as { icon: typeof ShieldCheck; label: string }[];
  const rt = responseTimeLabel(host.responseTimeHours);
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex items-center gap-4">
        <Avatar className="h-14 w-14">
          {host.avatar && <AvatarImage src={host.avatar} alt="" />}
          <AvatarFallback className="bg-secondary text-base font-semibold text-secondary-foreground">{host.name.slice(0, 1).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="text-base font-semibold text-foreground">Hosted by {host.name}</p>
          <p className="text-sm text-muted-foreground">
            {[since && `Hosting since ${since}`, host.occupation].filter(Boolean).join(" · ") || "Host"}
          </p>
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-lg bg-secondary px-2 py-3">
          <dt className="text-[11px] text-muted-foreground">Reviews</dt>
          <dd className="mt-0.5 text-sm font-semibold text-foreground">{host.reviewCount ?? 0}</dd>
        </div>
        <div className="rounded-lg bg-secondary px-2 py-3">
          <dt className="text-[11px] text-muted-foreground">Rating</dt>
          <dd className="mt-0.5 flex items-center justify-center gap-1 text-sm font-semibold text-foreground">
            {host.reviewAvg ? (
              <>
                <Star className="h-3.5 w-3.5 fill-warning text-warning" aria-hidden="true" />
                {host.reviewAvg.toFixed(1)}
              </>
            ) : (
              "New"
            )}
          </dd>
        </div>
        <div className="rounded-lg bg-secondary px-2 py-3">
          <dt className="text-[11px] text-muted-foreground">Listings</dt>
          <dd className="mt-0.5 text-sm font-semibold text-foreground">{host.activeListingCount ?? 0}</dd>
        </div>
      </dl>

      {(host.responseRate !== undefined || rt) && (
        <ul className="mt-4 space-y-1 text-sm text-foreground">
          {host.responseRate !== undefined && <li>Response rate: {Math.round(host.responseRate * 100)}%</li>}
          {rt && <li>Usually responds {rt}</li>}
        </ul>
      )}

      {badges.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {badges.map(({ icon: Icon, label }) => (
            <li key={label} className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success">
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
      )}

      {host.bio && <p className="mt-4 line-clamp-4 text-sm leading-relaxed text-foreground/90">{host.bio}</p>}

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        {canMessage && onMessage && (
          <Button onClick={onMessage} className="press gap-2">
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            Message host
          </Button>
        )}
        <Button asChild variant="outline">
          <Link href={`/landlords/${host._id}`}>View profile</Link>
        </Button>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">To protect your payment, never pay or communicate outside {SITE.name} before booking.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Reviews summary
// ---------------------------------------------------------------------------

export interface ReviewLike {
  rating: number;
  cleanliness?: number;
  accuracy?: number;
  communication?: number;
  location?: number;
  value?: number;
}

const CATEGORIES = [
  ["cleanliness", "Cleanliness"],
  ["accuracy", "Accuracy"],
  ["communication", "Communication"],
  ["location", "Location"],
  ["value", "Value"],
] as const;

export function categoryAverages(reviews: readonly ReviewLike[]) {
  return CATEGORIES.map(([key, label]) => {
    const vals = reviews.map((r) => r[key]).filter((v): v is number => typeof v === "number");
    return { key, label, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, count: vals.length };
  }).filter((c) => c.avg !== null) as { key: string; label: string; avg: number; count: number }[];
}

export function ReviewSummary({ ratingAvg, ratingCount, reviews }: { ratingAvg?: number; ratingCount: number; reviews: readonly ReviewLike[] }) {
  const cats = categoryAverages(reviews);
  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
      <div className="shrink-0">
        <p className="flex items-center gap-2 text-3xl font-semibold text-foreground">
          <Star className="h-7 w-7 fill-warning text-warning" aria-hidden="true" />
          {ratingAvg ? ratingAvg.toFixed(1) : "–"}
        </p>
        <p className="text-sm text-muted-foreground">
          {ratingCount} review{ratingCount === 1 ? "" : "s"}
        </p>
      </div>
      {cats.length > 0 && (
        <dl className="grid flex-1 grid-cols-1 gap-x-8 gap-y-2.5 sm:grid-cols-2">
          {cats.map((c) => (
            <div key={c.key} className="flex items-center gap-3 text-sm">
              <dt className="w-28 shrink-0 text-foreground">{c.label}</dt>
              <dd className="flex flex-1 items-center gap-2">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(c.avg / 5) * 100}%` }} />
                </span>
                <span className="w-7 text-right tabular-nums text-muted-foreground">{c.avg.toFixed(1)}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

export function ListingDetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-8" aria-busy="true" aria-label="Loading listing">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="mt-3 h-8 w-3/4" />
      <Skeleton className="mt-2 h-4 w-1/3" />
      <Skeleton className="mt-6 aspect-[4/3] w-full rounded-xl md:aspect-auto md:h-[420px] lg:h-[460px]" />
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <Skeleton className="h-6 w-1/2" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-5" />
            ))}
          </div>
          <Skeleton className="mt-6 h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
        <Skeleton className="hidden h-[420px] rounded-xl lg:block" />
      </div>
    </div>
  );
}
