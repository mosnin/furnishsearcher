"use client";

import { useId } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Thumb, UserAvatar } from "./media";
import { RoleBadge, StatusPill, type Role } from "./status-badge";
import { formatDateTime, formatMoney, formatRelative } from "./format";

export interface AdminUserData {
  _id: string;
  name: string;
  displayName?: string;
  email: string;
  role: Role;
  avatar?: string;
  city?: string;
  state?: string;
  createdAt: number;
  lastActiveAt?: number;
  suspended: boolean;
  suspendedReason?: string;
  identityVerified: boolean;
  phoneVerified: boolean;
  linkedinVerified: boolean;
  onboarded: boolean;
}

export interface UserListingSummary {
  _id: string;
  title: string;
  city: string;
  state: string;
  price: number;
  photo?: string | null;
}

export interface HostStatsData {
  activeListingCount: number;
  reviewCount: number;
  reviewAvg: number | null;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right text-sm text-foreground">{children}</dd>
    </div>
  );
}

/** Account detail for the users sheet. Data and handlers come from props (no Convex calls). */
export function UserDetail({
  user: u,
  isSelf,
  hostStats,
  listings,
  listingsLoading,
  verificationBusy,
  onVerificationChange,
}: {
  user: AdminUserData;
  isSelf: boolean;
  /** Public host stats; null when unavailable (e.g. suspended accounts are hidden from public queries). */
  hostStats?: HostStatsData | null;
  listings?: UserListingSummary[];
  listingsLoading?: boolean;
  verificationBusy?: boolean;
  onVerificationChange?: (field: "identityVerified" | "phoneVerified", value: boolean) => void;
}) {
  const isHost = u.role === "landlord" || u.role === "admin";
  const uid = useId();
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <UserAvatar src={u.avatar} name={u.name} size={56} />
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-foreground">
            {u.name}
            {isSelf ? <span className="ml-2 text-sm font-normal text-muted-foreground">(you)</span> : null}
          </p>
          <a href={`mailto:${u.email}`} className="block truncate text-sm text-primary hover:underline">
            {u.email}
          </a>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <RoleBadge role={u.role} />
            {u.suspended ? <StatusPill tone="danger">Suspended</StatusPill> : <StatusPill tone="success">Active</StatusPill>}
            {!u.onboarded ? <StatusPill tone="muted">Not onboarded</StatusPill> : null}
          </div>
        </div>
      </div>

      {u.suspended ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <p className="font-medium text-foreground">Suspension reason</p>
          <p className="mt-1 whitespace-pre-line text-muted-foreground">{u.suspendedReason || "No reason recorded."}</p>
        </div>
      ) : null}

      <dl className="divide-y divide-border rounded-lg border border-border px-4">
        <Row label="Joined">{formatDateTime(u.createdAt)}</Row>
        <Row label="Last active">{u.lastActiveAt ? formatRelative(u.lastActiveAt) : "Unknown"}</Row>
        <Row label="Location">{[u.city, u.state].filter(Boolean).join(", ") || "Not set"}</Row>
        {u.displayName ? <Row label="Display name">{u.displayName}</Row> : null}
        <Row label="LinkedIn">{u.linkedinVerified ? "Verified" : "Not verified"}</Row>
      </dl>

      <fieldset className="space-y-1 rounded-lg border border-border p-4" disabled={verificationBusy}>
        <legend className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Verification</legend>
        {(
          [
            ["identityVerified", "Identity verified", "ID checked by the trust team"],
            ["phoneVerified", "Phone verified", "Phone number confirmed"],
          ] as const
        ).map(([field, label, hint]) => (
          <div key={field} className="flex min-h-11 items-center justify-between gap-4">
            <Label htmlFor={`${uid}-verify-${field}`} className="cursor-pointer">
              <span className="block text-sm font-medium text-foreground">{label}</span>
              <span className="block text-xs font-normal text-muted-foreground">{hint}</span>
            </Label>
            <Switch
              id={`${uid}-verify-${field}`}
              checked={u[field]}
              className="pop"
              data-active={u[field]}
              onCheckedChange={(v) => onVerificationChange?.(field, v)}
            />
          </div>
        ))}
      </fieldset>

      {isHost ? (
        <section aria-labelledby={`${uid}-listings-title`}>
          <div className="flex items-center justify-between gap-2">
            <h3 id={`${uid}-listings-title`} className="text-sm font-semibold text-foreground">
              Live listings
            </h3>
            {u.role === "landlord" && !u.suspended ? (
              <Link
                href={`/landlords/${u._id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
              >
                Host profile <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                <span className="sr-only">(opens in new tab)</span>
              </Link>
            ) : null}
          </div>
          {hostStats ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {hostStats.activeListingCount} active · {hostStats.reviewCount} review{hostStats.reviewCount === 1 ? "" : "s"}
              {hostStats.reviewAvg !== null ? ` · ${hostStats.reviewAvg.toFixed(2)} average` : ""}
            </p>
          ) : null}
          {listingsLoading ? (
            <div className="mt-3 space-y-2">
              <Skeleton className="h-12 w-full rounded-lg" />
              <Skeleton className="h-12 w-full rounded-lg" />
            </div>
          ) : listings?.length ? (
            <ul className="mt-3 space-y-1">
              {listings.map((l) => (
                <li key={l._id}>
                  <Link
                    href={`/listings/${l._id}`}
                    className="flex min-h-11 items-center gap-3 rounded-lg p-1.5 transition-colors duration-fast hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Thumb src={l.photo} className="h-10 w-14" sizes="56px" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">{l.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {l.city}, {l.state} · {formatMoney(l.price)}/mo
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No live listings. Pending and inactive ones are in Moderation.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
