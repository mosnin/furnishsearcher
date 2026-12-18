import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { requireUser } from "./lib/auth";
import { accountPage, accountRole, accountRow } from "./lib/adminAccounts";
import { audit } from "./lib/audit";
import { applyAccountRole } from "./lib/accountRoles";
import { queueNameSync } from "./lib/inbox";
import { userError } from "./lib/errors";
import { syncUserSearchText } from "./lib/userSearch";
const role = accountRole;
export const list = query({
  args: {
    role: v.optional(v.union(v.literal("all"), role)),
    search: v.optional(v.string()),
    status: v.optional(
      v.union(v.literal("all"), v.literal("active"), v.literal("suspended")),
    ),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(accountRow),
  handler: async (ctx, args) => {
    const caller = await requireUser(ctx);
    if (caller.role !== "admin")
      throw userError("Platform admin access required.");
    return accountPage(ctx, args);
  },
});
export const update = mutation({
  args: { userId: v.id("users"), name: v.string(), role },
  returns: v.null(),
  handler: async (ctx, args) => {
    const caller = await requireUser(ctx);
    if (caller.role !== "admin")
      throw userError("Platform admin access required.");
    const name = args.name.trim();
    if (!name || name.length > 120)
      throw userError("Enter a name of 1 to 120 characters.");
    const previous = await applyAccountRole(
      ctx,
      caller,
      args.userId,
      args.role,
    );
    const renamed = name !== (previous.displayName ?? previous.name);
    if (renamed) {
      await ctx.db.patch(args.userId, { displayName: name });
      await syncUserSearchText(ctx, args.userId);
      await queueNameSync(ctx, args.userId);
    }
    if (previous.role !== args.role)
      await audit(ctx, {
        actorId: caller._id,
        action: "role.change",
        targetType: "users",
        targetId: args.userId,
        detail: { from: previous.role, to: args.role },
      });
    if (renamed)
      await audit(ctx, {
        actorId: caller._id,
        action: "user.rename",
        targetType: "users",
        targetId: args.userId,
        detail: { from: previous.displayName ?? previous.name, to: name },
      });
    return null;
  },
});
