import { v } from "convex/values";

// Owned by area E (00-plan section 5).

export const waitlistRole = v.union(
  v.literal("guest"),
  v.literal("host"),
  v.literal("both"),
);

export const waitlistStatus = v.union(
  v.literal("waiting"),
  v.literal("invited"),
  v.literal("joined"),
);

export const waitlistFields = {
  // Canonical (lowercased) address.
  email: v.string(),
  name: v.optional(v.string()),
  role: v.optional(waitlistRole),
  city: v.optional(v.string()),
  source: v.optional(v.string()),
  referredBy: v.optional(v.string()),
  status: waitlistStatus,
  createdAt: v.number(),
  invitedAt: v.optional(v.number()),
  invitedBy: v.optional(v.id("users")),
};
