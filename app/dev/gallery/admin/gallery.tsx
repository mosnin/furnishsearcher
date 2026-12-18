"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Building2,
  CalendarCheck,
  CalendarClock,
  Check,
  ClipboardCheck,
  Eye,
  Flag,
  Inbox,
  ListChecks,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/motion";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminSkeleton, ForbiddenPanel } from "@/components/admin/admin-gate";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AttentionQueue } from "@/components/admin/attention-queue";
import { AuditTable, type AuditRow } from "@/components/admin/audit-table";
import { BookingBreakdown } from "@/components/admin/booking-breakdown";
import { DataTable, type Column } from "@/components/admin/data-table";
import { EmptyState } from "@/components/admin/empty-state";
import { FilterTabs } from "@/components/admin/filter-tabs";
import { InboundMessage, type InboundData } from "@/components/admin/inbound-message";
import { KpiTile } from "@/components/admin/kpi-tile";
import { ListingPreview, type ListingPreviewData } from "@/components/admin/listing-preview";
import { PersonCell, Thumb } from "@/components/admin/media";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { ReportCard, type ReportCardData } from "@/components/admin/report-card";
import {
  BookingStatusBadge,
  ListingStatusBadge,
  ReportStatusBadge,
  RoleBadge,
  StatusPill,
  WaitlistStatusBadge,
} from "@/components/admin/status-badge";
import { TrendPanel, type DailyRow } from "@/components/admin/trend-panel";
import { UserDetail, type AdminUserData } from "@/components/admin/user-detail";
import { formatMoney, formatRelative } from "@/components/admin/format";

// Fixtures: fixed "now" so screenshots are stable.
const NOW = Date.UTC(2026, 11, 17, 12, 0, 0);
const DAY = 86_400_000;
const photo = (id: string) => `https://images.unsplash.com/${id}?w=800&q=70`;
const PHOTOS = [
  photo("photo-1505691938895-1758d7feb511"),
  photo("photo-1502672260266-1c1ef2d93688"),
  photo("photo-1493809842364-78817add7ffb"),
  photo("photo-1560448204-e02f11c3d0e2"),
];

const LISTINGS: (ListingPreviewData & { photos: string[] })[] = [
  {
    _id: "l1",
    title: "Sunny 2BR near the medical district",
    description:
      "Bright corner unit with a full kitchen, in-unit laundry and a dedicated desk. Ten minutes from three hospitals.\n\nQuiet building, keyless entry, monthly cleaning available.",
    city: "Houston",
    state: "TX",
    zip: "77030",
    address: "1200 Holcombe Blvd",
    price: 2450,
    bedrooms: 2,
    bathrooms: 1,
    propertyType: "Apartment",
    amenities: ["Wifi", "Washer", "Dryer", "Dedicated workspace", "Air conditioning"],
    photos: PHOTOS,
    tags: ["audience:travel-nurse", "style:modern"],
    petFriendly: true,
    utilitiesIncluded: true,
    parkingIncluded: false,
    availableFrom: Date.UTC(2027, 0, 1),
    minStay: 1,
    maxStay: 12,
    maxGuests: 3,
    securityDeposit: 500,
    cancellationPolicy: "moderate",
    houseRules: "No smoking. Quiet hours after 10 PM.",
    status: "pending",
    createdAt: NOW - 3 * 3600_000,
    landlord: { _id: "u2", name: "Dana Whitfield", email: "dana.w@example.com" },
  },
  {
    _id: "l2",
    title: "Rustic cabin with mountain views",
    description: "Wood stove, wraparound porch and fast fiber internet.",
    city: "Flagstaff",
    state: "AZ",
    zip: "86001",
    address: "",
    price: 1850,
    bedrooms: 1,
    bathrooms: 1,
    propertyType: "Cabin",
    amenities: ["Wifi", "Fireplace"],
    photos: [PHOTOS[2]],
    petFriendly: false,
    utilitiesIncluded: false,
    parkingIncluded: true,
    availableFrom: Date.UTC(2027, 1, 1),
    minStay: 3,
    status: "rejected",
    rejectionReason: "Photos are missing, low quality or not of this home",
    createdAt: NOW - 2 * DAY,
    landlord: { _id: "u3", name: "Marcus Lee", email: "marcus@example.com" },
  },
  {
    _id: "l3",
    title: "Downtown studio, walk to transit",
    description: "Compact studio.",
    city: "Denver",
    state: "CO",
    zip: "80202",
    address: "",
    price: 1600,
    bedrooms: 0,
    bathrooms: 1,
    propertyType: "Studio",
    amenities: [],
    photos: [],
    petFriendly: false,
    utilitiesIncluded: true,
    parkingIncluded: false,
    availableFrom: Date.UTC(2026, 11, 20),
    minStay: 1,
    status: "active",
    approvedAt: NOW - 9 * DAY,
    createdAt: NOW - 10 * DAY,
    landlord: null,
  },
];

const SERIES: DailyRow[] = Array.from({ length: 30 }, (_, i) => {
  const day = new Date(NOW - (29 - i) * DAY).toISOString().slice(0, 10);
  return { day, signups: [3, 5, 2, 7, 4, 6, 1][i % 7] + Math.floor(i / 10), listings: [0, 1, 0, 2, 1, 0, 1][i % 7] };
});

const USER: AdminUserData = {
  _id: "u2",
  name: "Dana Whitfield",
  email: "dana.w@example.com",
  role: "landlord",
  city: "Houston",
  state: "TX",
  createdAt: NOW - 120 * DAY,
  lastActiveAt: NOW - 2 * 3600_000,
  suspended: false,
  identityVerified: true,
  phoneVerified: false,
  linkedinVerified: false,
  onboarded: true,
};

const REPORTS: ReportCardData[] = [
  {
    _id: "r1",
    targetType: "listing",
    reason: "scam",
    details: "Host asked me to wire the deposit before seeing the place.",
    status: "open",
    createdAt: NOW - 5 * 3600_000,
    reporter: { _id: "u9", name: "Priya" },
    target: { kind: "listing", listing: { _id: "l1", title: LISTINGS[0].title, city: "Houston", state: "TX", photo: PHOTOS[0], status: "active" } },
  },
  {
    _id: "r2",
    targetType: "message",
    reason: "offensive",
    status: "open",
    createdAt: NOW - DAY,
    reporter: { _id: "u3", name: "Marcus" },
    target: {
      kind: "message",
      content: "Let's move this conversation off the platform, text me instead.",
      createdAt: NOW - DAY - 600_000,
      sender: { _id: "u7", name: "Jordan Smith", email: "jordan@example.com", role: "tenant", suspended: false },
      listingId: "l2",
    },
  },
  {
    _id: "r3",
    targetType: "review",
    reason: "inaccurate",
    status: "resolved",
    resolution: "Review describes a different property. Hidden.",
    createdAt: NOW - 6 * DAY,
    resolvedAt: NOW - 5 * DAY,
    reporter: { _id: "u2", name: "Dana" },
    target: { kind: "review", rating: 1, comment: "Terrible pool.", hidden: true, listingId: "l3" },
  },
  { _id: "r4", targetType: "user", reason: "spam", status: "dismissed", resolution: "Not spam.", createdAt: NOW - 8 * DAY, reporter: null, target: null },
];

const INBOUND: InboundData = {
  _id: "i1",
  kind: "press",
  name: "Alex Rivera",
  email: "alex@example.com",
  subject: "Interview request about mid-term rentals",
  message: "Hi there,\n\nI'm writing a piece on furnished monthly rentals for traveling nurses and would love 20 minutes with your team.",
  meta: JSON.stringify({ outlet: "Example Weekly", deadline: "Jan 10" }),
  status: "new",
  createdAt: NOW - 7 * 3600_000,
};

const AUDIT: AuditRow[] = [
  { _id: "a1", action: "listing.approve", targetTable: "listings", targetId: "k17abc123def456", createdAt: NOW - 600_000, actor: { _id: "u1", name: "Sam Admin", email: "sam@example.com" } },
  { _id: "a2", action: "user.suspend", targetTable: "users", targetId: "k98zyx765wvu432", detail: "Fraud or scam (deactivated 2 listing(s))", createdAt: NOW - 3 * 3600_000, actor: { _id: "u1", name: "Sam Admin", email: "sam@example.com" } },
  { _id: "a3", action: "user.promote_admin_bootstrap", targetTable: "users", targetId: "k55aaa111bbb222", createdAt: NOW - 30 * DAY, actor: null },
];

type ModRow = (typeof LISTINGS)[number];
const modColumns: Column<ModRow>[] = [
  {
    key: "listing",
    header: "Listing",
    skeleton: "w-48",
    cell: (r) => (
      <span className="flex min-w-0 max-w-[10rem] items-center gap-3 min-[400px]:max-w-[14rem] sm:max-w-[22rem]">
        <Thumb src={r.photos[0]} className="h-10 w-12 sm:h-12 sm:w-16" />
        <span className="min-w-0">
          <span className="block truncate font-medium text-foreground">{r.title}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {r.city}, {r.state} · {formatMoney(r.price)}/mo
          </span>
        </span>
      </span>
    ),
  },
  {
    key: "host",
    header: "Host",
    hideBelow: "md",
    cell: (r) => (r.landlord ? <PersonCell name={r.landlord.name} email={r.landlord.email} /> : <span className="text-muted-foreground">Unknown</span>),
  },
  { key: "created", header: "Submitted", hideBelow: "lg", cell: (r) => <span className="text-sm text-muted-foreground">{formatRelative(r.createdAt, NOW)}</span> },
  { key: "status", header: "Status", hideBelow: "sm", cell: (r) => <ListingStatusBadge status={r.status} /> },
  {
    key: "actions",
    header: <span className="sr-only">Actions</span>,
    align: "right",
    cell: (r) => (
      <div className="flex justify-end gap-1">
        <Button variant="ghost" size="icon" className="press hidden sm:inline-flex sm:h-9 sm:w-9" aria-label={`Preview ${r.title}`}>
          <Eye className="h-4 w-4" aria-hidden />
        </Button>
        {r.status === "pending" || r.status === "rejected" ? (
          <Button size="sm" className="press max-sm:h-11" aria-label={`Approve ${r.title}`}>
            <Check className="h-4 w-4 sm:mr-1.5" aria-hidden />
            <span className="max-sm:sr-only">Approve</span>
          </Button>
        ) : null}
        {r.status !== "rejected" ? (
          <Button variant="outline" size="sm" className="press max-sm:h-11" aria-label={`${r.status === "active" ? "Take down" : "Reject"} ${r.title}`}>
            <X className="h-4 w-4 sm:mr-1.5" aria-hidden />
            <span className="max-sm:sr-only">{r.status === "active" ? "Take down" : "Reject"}</span>
          </Button>
        ) : null}
      </div>
    ),
  },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="space-y-4 border-t border-border pt-8">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

const noop = () => () => {};

export function AdminGallery() {
  // Fixtures include local-time and relative dates, which differ between the server's
  // and the browser's clock/time zone. Render client-only to avoid hydration mismatches
  // (the real consoles only render data after a client-side Convex fetch).
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [tab, setTab] = useState<"pending" | "active" | "inactive" | "rejected" | "all">("pending");
  const [selected, setSelected] = useState<Set<string>>(new Set(["l1"]));
  const [dialog, setDialog] = useState(false);

  const tiles = [
    { label: "Users", value: "1,284", icon: Users, sub: "1,102 guests · 176 hosts · 96 new in 30d", href: "#" },
    { label: "Active listings", value: "212", icon: Building2, sub: "18 inactive · 4 rejected", href: "#" },
    { label: "Pending review", value: "7", icon: ClipboardCheck, sub: "Listings waiting for approval", attention: true, href: "#" },
    { label: "Open reports", value: "2", icon: Flag, sub: "Trust and safety queue", attention: true, href: "#" },
    { label: "Booking requests", value: "15", icon: CalendarClock, sub: "11 requested · 1 offered · 3 accepted", href: "#" },
    { label: "Booked stays", value: "48", icon: CalendarCheck, sub: "30 upcoming · 18 in stay · 120 completed", href: "#" },
    { label: "Waitlist", value: "200+", icon: ListChecks, sub: "People waiting for an invite", href: "#" },
    { label: "New inbound", value: "0", icon: Inbox, sub: "Contact, affiliate, press, newsletter", href: "#" },
  ];

  if (!mounted) {
    return (
      <main id="main" className="mx-auto max-w-7xl bg-muted/40 px-4 py-10 sm:px-6 lg:px-8">
        <AdminSkeleton />
      </main>
    );
  }

  return (
    <main id="main" className="mx-auto max-w-7xl space-y-10 bg-muted/40 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <p className="text-sm font-semibold text-muted-foreground">Gallery</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">Admin</h1>
        <p className="mt-2 text-sm text-muted-foreground">Fixture data only. Numbers below are placeholders for layout, not real metrics.</p>
      </div>

      <Section id="nav" title="Sub-navigation">
        <AdminNav pathname="/dashboard/admin/listings" badges={{ "/dashboard/admin/listings": "7", "/dashboard/admin/reports": "2" }} />
      </Section>

      <Section id="overview" title="Overview">
        <AdminPageHeader title="Overview" description="Live counts. Figures ending in + hit the 200-row scan limit." />
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {tiles.map((t, i) => (
            <Reveal key={t.label} index={i}>
              <KpiTile {...t} />
            </Reveal>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          <KpiTile label="Loading tile" icon={Users} loading />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <TrendPanel series={SERIES} />
            <BookingBreakdown
              counts={{
                requested: { count: 11, capped: false },
                offered: { count: 1, capped: false },
                accepted: { count: 3, capped: false },
                confirmed: { count: 30, capped: false },
                active: { count: 18, capped: false },
                completed: { count: 120, capped: false },
                declined: { count: 9, capped: false },
                cancelled: { count: 4, capped: false },
              }}
            />
          </div>
          <AttentionQueue
            className="lg:self-start"
            pendingCount="7"
            reportCount="2"
            inboundCount="0"
            listings={LISTINGS.slice(0, 2).map((l) => ({ ...l, photo: l.photos[0], hostName: l.landlord?.name }))}
            reports={REPORTS.slice(0, 2).map((r) => ({ ...r, targetTitle: r.target?.kind === "listing" ? r.target.listing?.title : null }))}
          />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <TrendPanel loading />
          <AttentionQueue pendingCount="0" reportCount="0" inboundCount="0" listings={[]} reports={[]} />
        </div>
      </Section>

      <Section id="moderation" title="Moderation table">
        <FilterTabs
          id="g-mod"
          label="Listing status"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "pending", label: "Pending", count: "7" },
            { value: "active", label: "Active", count: "212" },
            { value: "inactive", label: "Inactive", count: "18" },
            { value: "rejected", label: "Rejected", count: "4" },
            { value: "all", label: "All", count: "200+" },
          ]}
        />
        <DataTable caption="Listings" columns={modColumns} rows={LISTINGS} getRowId={(r) => r._id} status="CanLoadMore" activeRowId="l1" empty={null} panelId="g-mod-panel" />
        <DataTable caption="Listings loading" columns={modColumns} rows={undefined} getRowId={(r) => r._id} status="LoadingFirstPage" skeletonRows={3} empty={null} />
        <DataTable
          caption="Listings empty"
          columns={modColumns}
          rows={[]}
          getRowId={(r) => r._id}
          status="Exhausted"
          empty={<EmptyState icon={ClipboardCheck} title="Nothing to review" body="New and edited listings appear here until approved." />}
        />
        <p className="text-sm font-medium text-foreground">With selection (waitlist style)</p>
        <DataTable
          caption="Selectable"
          columns={modColumns.slice(0, 2)}
          rows={LISTINGS}
          getRowId={(r) => r._id}
          status="Exhausted"
          selection={{ selected, onChange: setSelected }}
          empty={null}
        />
      </Section>

      <Section id="preview" title="Listing review sheet content">
        <div className="max-w-xl rounded-xl border border-border bg-background p-5 shadow-sm">
          <ListingPreview listing={LISTINGS[0]} />
        </div>
        <div className="max-w-xl rounded-xl border border-border bg-background p-5 shadow-sm">
          <ListingPreview listing={LISTINGS[1]} />
        </div>
        <Button className="press" onClick={() => setDialog(true)}>
          Open reject dialog
        </Button>
        <ReasonDialog
          open={dialog}
          onOpenChange={setDialog}
          title="Reject listing"
          description="The host gets this reason by email and can edit and resubmit."
          confirmLabel="Reject listing"
          destructive
          reasonLabel="Reason for the host"
          presets={["Photos are missing, low quality or not of this home", "Description is incomplete or inaccurate", "Possible duplicate listing"]}
          onConfirm={() => new Promise((r) => setTimeout(r, 600))}
        />
      </Section>

      <Section id="users" title="User detail">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-border bg-background p-5 shadow-sm">
            <UserDetail
              user={USER}
              isSelf={false}
              hostStats={{ activeListingCount: 2, reviewCount: 14, reviewAvg: 4.86 }}
              listings={LISTINGS.slice(0, 2).map((l) => ({ ...l, photo: l.photos[0] }))}
            />
          </div>
          <div className="rounded-xl border border-border bg-background p-5 shadow-sm">
            <UserDetail
              user={{ ...USER, _id: "u7", name: "Jordan Smith", email: "jordan@example.com", role: "tenant", suspended: true, suspendedReason: "Harassment", identityVerified: false }}
              isSelf={false}
            />
          </div>
        </div>
      </Section>

      <Section id="reports" title="Reports">
        <div className="grid grid-cols-1 gap-3">
          {REPORTS.map((r) => (
            <ReportCard
              key={r._id}
              report={r}
              actions={
                r.status === "open" ? (
                  <>
                    <Button variant="ghost" className="press">
                      Dismiss
                    </Button>
                    <Button className="press">Resolve</Button>
                  </>
                ) : undefined
              }
            />
          ))}
        </div>
      </Section>

      <Section id="inbound" title="Inbound message">
        <div className="max-w-md rounded-xl border border-border bg-background p-5 shadow-sm">
          <InboundMessage item={INBOUND} onMarkHandled={() => undefined} />
        </div>
      </Section>

      <Section id="audit" title="Audit log">
        <AuditTable rows={AUDIT} status="Exhausted" />
      </Section>

      <Section id="badges" title="Status badges">
        <div className="flex flex-wrap gap-2">
          {(["pending", "active", "inactive", "rejected"] as const).map((s) => (
            <ListingStatusBadge key={s} status={s} />
          ))}
          {(["tenant", "landlord", "admin"] as const).map((r) => (
            <RoleBadge key={r} role={r} />
          ))}
          {(["requested", "accepted", "confirmed", "active", "completed", "cancelled", "expired"] as const).map((s) => (
            <BookingStatusBadge key={s} status={s} />
          ))}
          {(["open", "resolved", "dismissed"] as const).map((s) => (
            <ReportStatusBadge key={s} status={s} />
          ))}
          {(["waiting", "invited", "joined"] as const).map((s) => (
            <WaitlistStatusBadge key={s} status={s} />
          ))}
          <StatusPill tone="danger">Suspended</StatusPill>
        </div>
      </Section>

      <Section id="gate" title="Gate states">
        <ForbiddenPanel />
        <ForbiddenPanel signedOut />
        <AdminSkeleton />
      </Section>
    </main>
  );
}
