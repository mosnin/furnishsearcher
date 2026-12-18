"use client";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  PageHeader,
  Widget,
  Metric,
  ActionLink,
  Empty,
  Status,
} from "@/components/ui-system/primitives";
import { StaffListingReview } from "@/components/staff-listing-review";
import { ListingStatus } from "@/components/dashboard/home-widgets";
import { AccountState, roleLabels } from "@/components/admin/admin-ui";
import { formatDate } from "@/lib/utils";

const consoles = [
  {
    title: "User accounts",
    detail: "Change account types, suspend accounts and lift suspensions.",
    href: "/dashboard/admin/users",
  },
  {
    title: "Support & reports",
    detail: "Answer private cases and place or release holds.",
    href: "/dashboard/admin/support",
  },
  {
    title: "Review moderation",
    detail: "Publish, decline or remove submitted reviews and responses.",
    href: "/dashboard/admin/reviews",
  },
  {
    title: "Stay requests",
    detail: "Follow stay requests and offers across the platform.",
    href: "/dashboard/admin/bookings",
  },
  {
    title: "Waitlist",
    detail: "Invite people from the waitlist and export it as CSV.",
    href: "/dashboard/admin/waitlist",
  },
  {
    title: "Audit log",
    detail:
      "Every suspension, role change, hold, invite and moderation decision.",
    href: "/dashboard/admin/audit",
  },
];

/** "1,000+" when a bounded count reached its cap. */
const capped = (count: number, cap: boolean) =>
  `${count.toLocaleString("en-US")}${cap ? "+" : ""}`;

export default function AdminHome() {
  const overview = useQuery(api.admin.overview, {});
  const pending = useQuery(api.admin.listings, {
    status: "pending",
    paginationOpts: { cursor: null, numItems: 10 },
  });
  const accounts = useQuery(api.admin.users, {
    paginationOpts: { cursor: null, numItems: 5 },
  });
  return (
    <div className="ds-page">
      <PageHeader
        title="Platform overview"
        description="Listing review, accounts, trust and safety, and support."
        action={
          <ActionLink variant="primary" href="/dashboard/admin/users">
            Manage accounts
          </ActionLink>
        }
      />
      <div className="ds-metrics">
        <Metric
          label="Awaiting review"
          value={
            overview
              ? capped(
                  overview.pendingListings,
                  overview.listings.pending.capped,
                )
              : "—"
          }
          detail="Listings with a pending revision"
          loading={!overview}
        />
        <Metric
          label="Open cases"
          value={
            overview ? capped(overview.cases.count, overview.cases.capped) : "—"
          }
          detail="Support cases and reports not yet picked up"
          loading={!overview}
        />
        <Metric
          label="Waitlist"
          value={
            overview
              ? capped(overview.waiting.count, overview.waiting.capped)
              : "—"
          }
          detail="People waiting for an invite"
          loading={!overview}
        />
        <Metric
          label="Suspended accounts"
          value={
            overview
              ? capped(overview.suspended.count, overview.suspended.capped)
              : "—"
          }
          detail="Accounts blocked by staff"
          loading={!overview}
        />
      </div>
      <div className="ds-home-grid">
        <Widget
          title="Listing review queue"
          description="Newest pending revisions first"
          action={
            <ActionLink variant="ghost" href="/dashboard/admin/listings">
              All listings
            </ActionLink>
          }
        >
          {!pending ? (
            <Empty title="Loading review queue…" />
          ) : !pending.page.length ? (
            <Empty title="No listings awaiting review">
              New listing submissions and edits appear here.
            </Empty>
          ) : (
            <div className="ds-table-wrap">
              <table className="ds-table ds-admin-compact">
                <thead>
                  <tr>
                    <th>Listing</th>
                    <th>Owner</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Review</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pending.page.map((listing) => (
                    <tr key={listing._id}>
                      <td>
                        <strong>{listing.title}</strong>
                        <small>
                          {listing.city}, {listing.state}
                        </small>
                      </td>
                      <td>{listing.landlordName}</td>
                      <td>
                        <ListingStatus status={listing.status} />
                      </td>
                      <td>
                        <div className="ds-row-actions">
                          <StaffListingReview id={listing._id} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <footer className="ds-widget-footer">
            Up to 10 pending revisions. Check the current revision before
            approving.
          </footer>
        </Widget>
        <Widget title="Administration">
          <div className="ds-task-list">
            {consoles.map((item) => (
              <article className="ds-task-row" key={item.href}>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.detail}</p>
                </div>
                <ActionLink href={item.href}>Open</ActionLink>
              </article>
            ))}
          </div>
        </Widget>
        <Widget
          title="Newest accounts"
          className="ds-full"
          action={
            <ActionLink variant="ghost" href="/dashboard/admin/users">
              All accounts
            </ActionLink>
          }
        >
          {!accounts ? (
            <Empty title="Loading accounts…" />
          ) : (
            <div className="ds-table-wrap">
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.page.map((account) => (
                    <tr key={account.id}>
                      <td>
                        <strong>{account.name}</strong>
                        <small>{account.email}</small>
                      </td>
                      <td>
                        <Status>{roleLabels[account.role]}</Status>
                      </td>
                      <td>
                        <AccountState
                          offboarded={account.offboarded}
                          suspendedAt={account.suspendedAt}
                        />
                      </td>
                      <td>{formatDate(account.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Widget>
      </div>
    </div>
  );
}
