import { v } from "convex/values";
// `offered` (a host's special offer awaiting the traveler) and `expired` (a
// request or offer nobody answered in time) are reserved for area B's offer and
// expiry work. No code path writes them yet (00-plan 1B).
export const inquiryStatus = v.union(
  v.literal("pending"),
  v.literal("accepted"),
  v.literal("declined"),
  v.literal("withdrawn"),
  v.literal("cancelled"),
  v.literal("offered"),
  v.literal("expired"),
);
// Special offers and expiry (area B). All optional; nothing writes them yet.
// `origin: "offer"` marks a stay the host offered; absent means a traveler request.
export const offerFields = {
  expiresAt: v.optional(v.number()),
  origin: v.optional(v.literal("offer")),
  offerMonthlyRateCents: v.optional(v.number()),
  offeredMoveIn: v.optional(v.number()),
  offeredMoveOut: v.optional(v.number()),
};
export const changeKind = v.union(v.literal("dates"), v.literal("cancel"));
export const originalRequest = v.object({
  moveIn: v.number(),
  moveOut: v.number(),
  occupants: v.number(),
  pets: v.boolean(),
  message: v.string(),
  createdAt: v.number(),
});
export const changeStatus = v.union(
  v.literal("pending"),
  v.literal("accepted"),
  v.literal("declined"),
  v.literal("withdrawn"),
  v.literal("superseded"),
);
export const eventAction = v.union(
  v.literal("inquiry_created"),
  v.literal("rental_tool_requested"),
  v.literal("rental_tool_received"),
  v.literal("rental_tool_owner_update"),
  v.literal("document_shared"),
  v.literal("document_received"),
  v.literal("document_unshared"),
  v.literal("confirmed"),
  v.literal("declined"),
  v.literal("withdrawn"),
  v.literal("change_requested"),
  v.literal("change_declined"),
  v.literal("change_withdrawn"),
  v.literal("dates_changed"),
  v.literal("cancelled"),
  v.literal("calendar_repaired"),
  // Reserved for area B (special offers and expiry); not written yet.
  v.literal("offer_sent"),
  v.literal("offer_accepted"),
  v.literal("offer_declined"),
  v.literal("expired"),
);
export const changeFields = {
  inquiryId: v.id("bookingInquiries"),
  proposerId: v.id("users"),
  kind: changeKind,
  status: changeStatus,
  baseRevision: v.number(),
  moveIn: v.optional(v.number()),
  moveOut: v.optional(v.number()),
  reason: v.string(),
  clientRequestId: v.string(),
  createdAt: v.number(),
  agreementRecorded: v.optional(v.boolean()),
  decidedAt: v.optional(v.number()),
  decidedBy: v.optional(v.id("users")),
};
export const changeDoc = v.object({
  ...changeFields,
  _id: v.id("bookingChanges"),
  _creationTime: v.number(),
});
export const inquiryDoc = v.object({
  clientRequestId: v.optional(v.string()),
  conversationId: v.optional(v.id("conversations")),
  originalRequest: v.optional(originalRequest),
  _id: v.id("bookingInquiries"),
  _creationTime: v.number(),
  listingId: v.id("listings"),
  tenantId: v.id("users"),
  landlordId: v.id("users"),
  moveIn: v.number(),
  moveOut: v.number(),
  occupants: v.number(),
  pets: v.boolean(),
  message: v.string(),
  status: inquiryStatus,
  createdAt: v.number(),
  updatedAt: v.number(),
  availabilityBlockId: v.optional(v.id("availabilityBlocks")),
  minimumStayDaysAtConfirmation: v.optional(v.number()),
  lifecycleRevision: v.optional(v.number()),
  pendingBookingChangeId: v.optional(v.id("bookingChanges")),
  cancelledAt: v.optional(v.number()),
  cancelledEffectiveEnd: v.optional(v.number()),
  ...offerFields,
});
