import { cn } from "@/lib/utils";

export type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "muted";

const TONE: Record<Tone, { pill: string; dot: string }> = {
  success: { pill: "border-success/30 bg-success/10", dot: "bg-success" },
  warning: { pill: "border-warning/40 bg-warning/15", dot: "bg-warning" },
  danger: { pill: "border-destructive/30 bg-destructive/10", dot: "bg-destructive" },
  info: { pill: "border-primary/20 bg-primary/[0.07]", dot: "bg-primary" },
  neutral: { pill: "border-border bg-secondary", dot: "bg-muted-foreground" },
  muted: { pill: "border-border bg-background", dot: "bg-border" },
};

/** Token-based status pill: tinted background + colored dot + readable foreground text. */
export function StatusPill({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium text-foreground",
        TONE[tone].pill,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", TONE[tone].dot)} aria-hidden />
      {children}
    </span>
  );
}

export type ListingStatus = "active" | "pending" | "inactive" | "rejected";
const LISTING: Record<ListingStatus, { tone: Tone; label: string }> = {
  active: { tone: "success", label: "Active" },
  pending: { tone: "warning", label: "Pending review" },
  inactive: { tone: "neutral", label: "Inactive" },
  rejected: { tone: "danger", label: "Rejected" },
};
export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  const s = LISTING[status];
  return <StatusPill tone={s.tone}>{s.label}</StatusPill>;
}

export type Role = "tenant" | "landlord" | "admin";
export const ROLE_LABEL: Record<Role, string> = { tenant: "Guest", landlord: "Host", admin: "Admin" };
const ROLE_TONE: Record<Role, Tone> = { tenant: "muted", landlord: "info", admin: "warning" };
export function RoleBadge({ role }: { role: Role }) {
  return <StatusPill tone={ROLE_TONE[role]}>{ROLE_LABEL[role]}</StatusPill>;
}

export type BookingStatus =
  | "requested"
  | "offered"
  | "accepted"
  | "confirmed"
  | "active"
  | "completed"
  | "declined"
  | "withdrawn"
  | "cancelled"
  | "expired";
export const BOOKING_STATUSES: BookingStatus[] = [
  "requested",
  "offered",
  "accepted",
  "confirmed",
  "active",
  "completed",
  "declined",
  "withdrawn",
  "cancelled",
  "expired",
];
const BOOKING_TONE: Record<BookingStatus, Tone> = {
  requested: "warning",
  offered: "warning",
  accepted: "info",
  confirmed: "success",
  active: "success",
  completed: "neutral",
  declined: "danger",
  withdrawn: "muted",
  cancelled: "danger",
  expired: "muted",
};
export const BOOKING_LABEL: Record<BookingStatus, string> = {
  requested: "Requested",
  offered: "Offered",
  accepted: "Accepted",
  confirmed: "Confirmed",
  active: "In stay",
  completed: "Completed",
  declined: "Declined",
  withdrawn: "Withdrawn",
  cancelled: "Cancelled",
  expired: "Expired",
};
export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <StatusPill tone={BOOKING_TONE[status]}>{BOOKING_LABEL[status]}</StatusPill>;
}

export type ReportStatus = "open" | "resolved" | "dismissed";
const REPORT: Record<ReportStatus, { tone: Tone; label: string }> = {
  open: { tone: "warning", label: "Open" },
  resolved: { tone: "success", label: "Resolved" },
  dismissed: { tone: "muted", label: "Dismissed" },
};
export function ReportStatusBadge({ status }: { status: ReportStatus }) {
  return <StatusPill tone={REPORT[status].tone}>{REPORT[status].label}</StatusPill>;
}

export type WaitlistStatus = "waiting" | "invited" | "joined";
const WAITLIST: Record<WaitlistStatus, { tone: Tone; label: string }> = {
  waiting: { tone: "warning", label: "Waiting" },
  invited: { tone: "info", label: "Invited" },
  joined: { tone: "success", label: "Joined" },
};
export function WaitlistStatusBadge({ status }: { status: WaitlistStatus }) {
  return <StatusPill tone={WAITLIST[status].tone}>{WAITLIST[status].label}</StatusPill>;
}
