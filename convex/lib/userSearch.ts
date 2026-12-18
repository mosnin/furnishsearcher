import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

/** dataMigrations row that marks every users row as carrying `searchText`. */
export const USER_SEARCH_MIGRATION = "userSearchTextV1";

type Searchable = Pick<
  Doc<"users">,
  "name" | "email" | "displayName" | "firstName" | "lastName"
>;

/**
 * The text the `search_people` index reads: every name the admin table may
 * show for the account, then the sign-in email. Lowercased and deduplicated;
 * the index tokenizes on spaces and punctuation, so "jane.doe@example.com"
 * also matches "jane" and "doe".
 */
export function userSearchText(user: Searchable) {
  const parts = [user.displayName, user.name, user.firstName, user.lastName, user.email]
    .map((part) => part?.trim().toLowerCase() ?? "")
    .filter(Boolean);
  return [...new Set(parts)].join(" ").slice(0, 1000);
}

/**
 * Brings `searchText` up to date after a write that may change a name or the
 * email. Every such write path calls it (ensureCurrent, profile and admin
 * edits, the Better Auth user trigger, seeding).
 */
export async function syncUserSearchText(ctx: MutationCtx, userId: Id<"users">) {
  const user = await ctx.db.get(userId);
  if (!user) return;
  const searchText = userSearchText(user);
  if (user.searchText !== searchText) await ctx.db.patch(user._id, { searchText });
}
