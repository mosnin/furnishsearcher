import Link from "next/link";
import { Check, ExternalLink, Minus } from "lucide-react";
import { tagLabel } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";
import { Thumb } from "./media";
import { ListingStatusBadge, type ListingStatus } from "./status-badge";
import { formatDateTime, formatMoney, formatUtcDate } from "./format";

export interface ListingPreviewData {
  _id: string;
  title: string;
  description: string;
  city: string;
  state: string;
  zip: string;
  address: string;
  price: number;
  bedrooms: number;
  bathrooms: number;
  propertyType: string;
  amenities: string[];
  photos: string[];
  tags?: string[];
  petFriendly: boolean;
  utilitiesIncluded: boolean;
  parkingIncluded: boolean;
  availableFrom: number;
  minStay: number;
  maxStay?: number;
  maxGuests?: number;
  securityDeposit?: number;
  cleaningFee?: number;
  cancellationPolicy?: "flexible" | "moderate" | "strict";
  houseRules?: string;
  status: ListingStatus;
  rejectionReason?: string;
  approvedAt?: number;
  createdAt: number;
  updatedAt?: number;
  landlord: { _id: string; name: string; email: string } | null;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-foreground">{children}</dd>
    </div>
  );
}

function YesNo({ on, label }: { on: boolean; label: string }) {
  return (
    <li className={cn("flex items-center gap-1.5 text-sm", on ? "text-foreground" : "text-muted-foreground")}>
      {on ? <Check className="h-4 w-4" aria-hidden /> : <Minus className="h-4 w-4" aria-hidden />}
      {label}
      <span className="sr-only">{on ? ": yes" : ": no"}</span>
    </li>
  );
}

/** Everything a moderator needs to decide: photos, copy, tags, host, terms. */
export function ListingPreview({ listing: l }: { listing: ListingPreviewData }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <ListingStatusBadge status={l.status} />
        <span className="text-xs text-muted-foreground">Submitted {formatDateTime(l.createdAt)}</span>
      </div>

      {l.rejectionReason && l.status === "rejected" ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <p className="font-medium text-foreground">Rejection reason</p>
          <p className="mt-1 whitespace-pre-line break-words text-muted-foreground">{l.rejectionReason}</p>
        </div>
      ) : null}

      {l.photos.length ? (
        <div>
          <p className="mb-2 text-xs text-muted-foreground">
            {l.photos.length} photo{l.photos.length === 1 ? "" : "s"}
            {l.photos.length > 9 ? " · showing the first 9" : ""}
          </p>
          <ul className="grid grid-cols-3 gap-2">
            {l.photos.slice(0, 9).map((p, i) => (
              <li key={`${p}-${i}`} className={cn(i === 0 && "col-span-3")}>
                <a
                  href={/^https?:\/\//i.test(p) ? p : undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Thumb
                    src={p}
                    alt={`Photo ${i + 1} of ${l.title}`}
                    className={i === 0 ? "aspect-[16/9] w-full" : "aspect-square w-full"}
                    sizes={i === 0 ? "(max-width: 640px) 100vw, 560px" : "180px"}
                  />
                  <span className="sr-only"> (opens full size in new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">No photos uploaded.</p>
      )}

      <div>
        <h3 className="break-words text-lg font-semibold text-foreground">{l.title}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {l.propertyType} · {l.address ? `${l.address}, ` : ""}
          {l.city}, {l.state} {l.zip}
        </p>
        <p className="mt-3 whitespace-pre-line break-words text-sm leading-6 text-foreground">{l.description}</p>
      </div>

      <dl className="grid grid-cols-2 gap-4 rounded-lg bg-muted/50 p-4 sm:grid-cols-3">
        <Fact label="Monthly rent">{formatMoney(l.price)}</Fact>
        <Fact label="Beds / baths">
          {l.bedrooms} / {l.bathrooms}
        </Fact>
        <Fact label="Max guests">{l.maxGuests ?? "Not set"}</Fact>
        <Fact label="Available from">{formatUtcDate(l.availableFrom)}</Fact>
        <Fact label="Stay length">
          {l.minStay}
          {l.maxStay ? `–${l.maxStay}` : "+"} months
        </Fact>
        <Fact label="Cancellation">{l.cancellationPolicy ? l.cancellationPolicy[0].toUpperCase() + l.cancellationPolicy.slice(1) : "Not set"}</Fact>
        <Fact label="Deposit">{l.securityDeposit !== undefined ? formatMoney(l.securityDeposit) : "None"}</Fact>
        <Fact label="Cleaning fee">{l.cleaningFee !== undefined ? formatMoney(l.cleaningFee) : "None"}</Fact>
      </dl>

      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        <YesNo on={l.petFriendly} label="Pets allowed" />
        <YesNo on={l.utilitiesIncluded} label="Utilities included" />
        <YesNo on={l.parkingIncluded} label="Parking" />
      </ul>

      {l.tags?.length ? (
        <div>
          <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Tags</h4>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {l.tags.map((t) => (
              <li key={t} className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs text-foreground">
                {tagLabel(t)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {l.amenities.length ? (
        <div>
          <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Amenities</h4>
          <p className="mt-2 text-sm text-foreground">{l.amenities.join(" · ")}</p>
        </div>
      ) : null}

      {l.houseRules ? (
        <div>
          <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">House rules</h4>
          <p className="mt-2 whitespace-pre-line break-words text-sm text-foreground">{l.houseRules}</p>
        </div>
      ) : null}

      <div className="rounded-lg border border-border p-4">
        <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Host</h4>
        {l.landlord ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{l.landlord.name}</p>
              <a href={`mailto:${l.landlord.email}`} className="block truncate text-xs text-primary hover:underline">
                {l.landlord.email}
              </a>
            </div>
            <Link
              href={`/landlords/${l.landlord._id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
            >
              Host profile <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              <span className="sr-only">(opens in new tab)</span>
            </Link>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Host account not found.</p>
        )}
      </div>

      {l.approvedAt ? <p className="text-xs text-muted-foreground">Last approved {formatDateTime(l.approvedAt)}</p> : null}
    </div>
  );
}
