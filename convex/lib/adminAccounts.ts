import { v, type Infer } from "convex/values";
import type { PaginationOptions } from "convex/server";
import type { QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { canonicalEmail } from "../../lib/email-contact";
import { isOffboarded } from "./auth";
import { authUsersByEmail } from "./authUsers";
import { userError } from "./errors";
import { USER_SEARCH_MIGRATION } from "./userSearch";

export const accountRole = v.union(
  v.literal("tenant"),
  v.literal("landlord"),
  v.literal("admin"),
);

/** One row of the admin account table. Never the full user document. */
export const accountRow = v.object({
  id: v.id("users"),
  name: v.string(),
  email: v.string(),
  role: accountRole,
  createdAt: v.number(),
  offboarded: v.boolean(),
  suspendedAt: v.optional(v.number()),
  suspendedReason: v.optional(v.string()),
});
export type AccountRow = Infer<typeof accountRow>;

export function toAccountRow(row: Doc<"users">): AccountRow {
  return {
    id: row._id,
    name: row.displayName ?? row.name,
    email: row.email,
    role: row.role,
    createdAt: row.createdAt,
    offboarded: isOffboarded(row),
    ...(row.suspendedAt !== undefined
      ? { suspendedAt: row.suspendedAt, suspendedReason: row.suspendedReason }
      : {}),
  };
}

export type AccountFilter = {
  paginationOpts: PaginationOptions;
  search?: string;
  role?: "all" | Doc<"users">["role"];
  status?: "all" | "active" | "suspended";
};

const PAGE_MAX = 20;

function keep(row: Doc<"users">, filter: AccountFilter) {
  if (filter.role && filter.role !== "all" && row.role !== filter.role) return false;
  if (filter.status === "suspended" && row.suspendedAt === undefined) return false;
  if (
    filter.status === "active" &&
    (row.suspendedAt !== undefined || isOffboarded(row))
  )
    return false;
  return true;
}

/** Prefix on cursors of the `search_people` path; see `accountPage`. */
const PEOPLE_CURSOR = "ppl:";

/**
 * Accounts for the admin table (04 M7, L6).
 * - A search containing "@" is an exact, indexed email lookup: the Better Auth
 *   user's email index, then the linked app row, plus unlinked legacy rows by
 *   their verified email. It returns every match in one finished page.
 * - Any other search reads the `search_people` full-text index (names and
 *   email, best match first, role filtered by the index) once the
 *   `userSearchTextV1` backfill is complete (users.backfillSearchText). Until
 *   then it matches name or email within each newest-first page of at most 20
 *   rows, so a page can be short and the caller keeps loading.
 *   Cursors of the index path carry a `ppl:` prefix: when the backfill
 *   finishes mid-pagination, a cursor from the other path restarts from the
 *   first page instead of failing.
 * - The suspended filter pages the `by_suspended` index, most recently
 *   suspended first; other filters page newest first.
 */
export async function accountPage(ctx: QueryCtx, filter: AccountFilter) {
  const term = filter.search?.trim().toLowerCase() ?? "";
  if (term.length > 120) throw userError("Shorten the account search.");
  if (term.includes("@")) {
    let email: string;
    try {
      email = canonicalEmail(term);
    } catch {
      throw userError("Enter a complete email address, or search by name.");
    }
    const rows = new Map<string, Doc<"users">>();
    for (const authUser of await authUsersByEmail(ctx, email, 5)) {
      const row = await ctx.db
        .query("users")
        .withIndex("by_auth_user_id", (q) => q.eq("authUserId", authUser._id))
        .unique();
      if (row) rows.set(row._id, row);
    }
    for (const row of await ctx.db
      .query("users")
      .withIndex("by_legacy_verified_email", (q) => q.eq("legacyVerifiedEmail", email))
      .take(5))
      rows.set(row._id, row);
    return {
      page: [...rows.values()]
        .filter((row) => keep(row, filter))
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(toAccountRow),
      isDone: true,
      continueCursor: "",
    };
  }
  const role = filter.role && filter.role !== "all" ? filter.role : undefined;
  const numItems = Math.max(1, Math.min(PAGE_MAX, filter.paginationOpts.numItems));
  const cursor = filter.paginationOpts.cursor;
  const peopleCursor = cursor?.startsWith(PEOPLE_CURSOR) ? cursor : null;
  if (term) {
    const ready = await ctx.db
      .query("dataMigrations")
      .withIndex("by_name", (q) => q.eq("name", USER_SEARCH_MIGRATION))
      .unique();
    if (ready?.complete) {
      const result = await ctx.db
        .query("users")
        .withSearchIndex("search_people", (q) =>
          role ? q.search("searchText", term).eq("role", role) : q.search("searchText", term),
        )
        .paginate({
          ...filter.paginationOpts,
          // A cursor of the newest-first path (issued before the backfill
          // finished) is not valid here: start over.
          cursor: peopleCursor?.slice(PEOPLE_CURSOR.length) ?? null,
          numItems,
        });
      return {
        ...result,
        continueCursor: result.continueCursor
          ? `${PEOPLE_CURSOR}${result.continueCursor}`
          : "",
        page: result.page.filter((row) => keep(row, filter)).map(toAccountRow),
      };
    }
  }
  const opts = {
    ...filter.paginationOpts,
    cursor: peopleCursor ? null : cursor,
    numItems,
  };
  const result = await (
    filter.status === "suspended"
      ? ctx.db
          .query("users")
          .withIndex("by_suspended", (q) => q.gte("suspendedAt", 0))
      : role
        ? ctx.db.query("users").withIndex("by_role_created", (q) => q.eq("role", role))
        : ctx.db.query("users")
  )
    .order("desc")
    .paginate(opts);
  return {
    ...result,
    page: result.page
      .filter(
        (row) =>
          keep(row, filter) &&
          (!term ||
            `${row.displayName ?? row.name} ${row.email}`.toLowerCase().includes(term)),
      )
      .map(toAccountRow),
  };
}

/** Neutralises spreadsheet formulas and quotes a CSV cell (RFC 4180). */
export function csvCell(value: string | number | undefined) {
  let text = value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
