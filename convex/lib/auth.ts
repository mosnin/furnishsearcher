import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

type Ctx = QueryCtx | MutationCtx;

/** The signed-in user's Convex row, or null when signed out / not yet synced. */
export async function getCurrentUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();
}

export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const user = await getCurrentUser(ctx);
  if (!user) throw new Error("Not authenticated");
  if (user.suspended) throw new Error("Account suspended");
  return user;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw new Error("Admin access required");
  return user;
}

export function isAdmin(user: Doc<"users"> | null | undefined): boolean {
  return user?.role === "admin";
}

/** Listing owner or admin. Returns both caller and listing. */
export async function requireListingOwner(ctx: Ctx, listingId: Id<"listings">) {
  const user = await requireUser(ctx);
  const listing = await ctx.db.get(listingId);
  if (!listing) throw new Error("Listing not found");
  if (listing.landlordId !== user._id && user.role !== "admin") throw new Error("Not authorized");
  return { user, listing };
}

/** Fields safe to show to any visitor. Never includes email, phone or clerkId. */
export function publicUser(user: Doc<"users"> | null) {
  if (!user) return null;
  return {
    _id: user._id,
    name: user.displayName || user.firstName || user.name.split(" ")[0] || "Member",
    avatar: user.profilePhoto ?? user.avatar,
    city: user.city,
    state: user.state,
    occupation: user.occupation,
    bio: user.bio,
    role: user.role,
    createdAt: user.createdAt,
    phoneVerified: user.phoneVerified ?? false,
    identityVerified: user.identityVerified ?? false,
    linkedinVerified: user.linkedinVerified ?? false,
    responseRate: user.responseRate,
    responseTimeHours: user.responseTimeHours,
  };
}

export async function audit(
  ctx: MutationCtx,
  actorId: Id<"users"> | undefined,
  action: string,
  target: { table: string; id: string },
  detail?: string
) {
  await ctx.db.insert("auditLog", {
    actorId,
    action,
    targetTable: target.table,
    targetId: target.id,
    detail,
    createdAt: Date.now(),
  });
}
