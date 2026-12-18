export type ReportReason = "scam" | "inaccurate" | "offensive" | "discrimination" | "safety" | "spam" | "other";
export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  scam: "Scam or fraud",
  inaccurate: "Inaccurate",
  offensive: "Offensive",
  discrimination: "Discrimination",
  safety: "Safety",
  spam: "Spam",
  other: "Other",
};

export type ReportTargetType = "listing" | "user" | "message" | "review";
export const TARGET_LABEL: Record<ReportTargetType, string> = {
  listing: "Listing",
  user: "User",
  message: "Message",
  review: "Review",
};

export type InboundKind = "contact" | "affiliate" | "press" | "newsletter";
export const INBOUND_KIND_LABEL: Record<InboundKind, string> = {
  contact: "Contact",
  affiliate: "Affiliate",
  press: "Press",
  newsletter: "Newsletter",
};

export const WAITLIST_ROLE_LABEL: Record<"guest" | "host" | "both", string> = {
  guest: "Guest",
  host: "Host",
  both: "Guest and host",
};
