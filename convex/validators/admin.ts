import { v } from "convex/values";

// Owned by area E (00-plan section 5). Table shapes are frozen in schema.ts after
// Phase 1B; refine a shape here, never by editing schema.ts.

/** Fixed-window counters for `convex/lib/rateLimit.ts`. Keys are server-derived. */
export const rateLimitFields = {
  key: v.string(),
  windowStart: v.number(),
  count: v.number(),
};

/** One privileged action, written by `convex/lib/audit.ts`. */
export const auditLogFields = {
  // Absent for system actions (crons, webhooks).
  actorId: v.optional(v.id("users")),
  action: v.string(),
  targetType: v.string(),
  targetId: v.string(),
  detail: v.optional(v.string()),
  createdAt: v.number(),
};
