"use client";

import { useQuery } from "convex/react";
import { Building2, CalendarCheck, CalendarClock, ClipboardCheck, Flag, Inbox, ListChecks, Users } from "lucide-react";
import { Reveal } from "@/components/motion";
import { api } from "@/convex/_generated/api";
import { AdminPageHeader } from "../page-header";
import { KpiTile } from "../kpi-tile";
import { TrendPanel } from "../trend-panel";
import { AttentionQueue } from "../attention-queue";
import { BookingBreakdown } from "../booking-breakdown";
import { formatCount, sumCounts } from "../format";

const FIRST_5 = { numItems: 5, cursor: null };

export function OverviewConsole() {
  const o = useQuery(api.admin.overview);
  const pending = useQuery(api.listings.adminList, { status: "pending", paginationOpts: FIRST_5 });
  const reports = useQuery(api.admin.listReports, { status: "open", paginationOpts: FIRST_5 });
  const loading = o === undefined;

  const users = o ? sumCounts([o.usersByRole.tenant, o.usersByRole.landlord, o.usersByRole.admin]) : undefined;
  const signups30 = o ? o.series.reduce((n, d) => n + d.signups, 0) : 0;
  const b = o?.bookingsByStatus;
  const awaiting = b ? sumCounts([b.requested, b.offered, b.accepted]) : undefined;
  const booked = b ? sumCounts([b.confirmed, b.active]) : undefined;

  const tiles = [
    {
      label: "Users",
      value: formatCount(users),
      icon: Users,
      href: "/dashboard/admin/users",
      sub: o
        ? `${formatCount(o.usersByRole.tenant)} guests · ${formatCount(o.usersByRole.landlord)} hosts · ${signups30.toLocaleString("en-US")}${o.seriesCapped ? "+" : ""} new in 30d`
        : undefined,
    },
    {
      label: "Active listings",
      value: formatCount(o?.listingsByStatus.active),
      icon: Building2,
      href: "/dashboard/admin/listings?status=active",
      sub: o ? `${formatCount(o.listingsByStatus.inactive)} inactive · ${formatCount(o.listingsByStatus.rejected)} rejected` : undefined,
    },
    {
      label: "Pending review",
      value: formatCount(o?.listingsByStatus.pending),
      icon: ClipboardCheck,
      href: "/dashboard/admin/listings",
      attention: (o?.listingsByStatus.pending.count ?? 0) > 0,
      sub: "Listings waiting for approval",
    },
    {
      label: "Open reports",
      value: formatCount(o?.openReports),
      icon: Flag,
      href: "/dashboard/admin/reports",
      attention: (o?.openReports.count ?? 0) > 0,
      sub: "Trust and safety queue",
    },
    {
      label: "Booking requests",
      value: formatCount(awaiting),
      icon: CalendarClock,
      href: "/dashboard/admin/bookings?status=requested",
      sub: b ? `${formatCount(b.requested)} requested · ${formatCount(b.offered)} offered · ${formatCount(b.accepted)} accepted` : undefined,
    },
    {
      label: "Booked stays",
      value: formatCount(booked),
      icon: CalendarCheck,
      href: "/dashboard/admin/bookings?status=confirmed",
      sub: b ? `${formatCount(b.confirmed)} upcoming · ${formatCount(b.active)} in stay · ${formatCount(b.completed)} completed` : undefined,
    },
    {
      label: "Waitlist",
      value: formatCount(o?.waitlistWaiting),
      icon: ListChecks,
      href: "/dashboard/admin/waitlist",
      sub: "People waiting for an invite",
    },
    {
      label: "New inbound",
      value: formatCount(o?.newInbound),
      icon: Inbox,
      href: "/dashboard/admin/inbound",
      attention: (o?.newInbound.count ?? 0) > 0,
      sub: "Contact, affiliate, press, newsletter",
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Overview"
        description={
          o ? `Live counts. Figures ending in + hit the ${o.countCap}-row scan limit.` : "Live counts across the marketplace."
        }
      />
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t, i) => (
          <Reveal key={t.label} index={i}>
            <KpiTile {...t} loading={loading} />
          </Reveal>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <TrendPanel series={o?.series} capped={o?.seriesCapped} loading={loading} />
          <BookingBreakdown counts={o?.bookingsByStatus} loading={loading} />
        </div>
        <AttentionQueue
          className="lg:self-start"
          loading={pending === undefined || reports === undefined}
          pendingCount={formatCount(o?.listingsByStatus.pending)}
          reportCount={formatCount(o?.openReports)}
          inboundCount={formatCount(o?.newInbound)}
          listings={pending?.page.map((l) => ({
            _id: l._id,
            title: l.title,
            city: l.city,
            state: l.state,
            photo: l.photos[0] ?? null,
            hostName: l.landlord?.name ?? null,
            createdAt: l.createdAt,
          }))}
          reports={reports?.page.map((r) => ({
            _id: r._id,
            reason: r.reason,
            targetType: r.targetType,
            targetTitle:
              r.target?.kind === "listing"
                ? r.target.listing?.title
                : r.target?.kind === "user"
                  ? r.target.user.name
                  : null,
            createdAt: r.createdAt,
          }))}
        />
      </div>
    </div>
  );
}
