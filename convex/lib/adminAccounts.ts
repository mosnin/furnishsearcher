import { v, type Infer } from "convex/values";
import type { PaginationOptions } from "convex/server";
import type { QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { canonicalEmail } from "../../lib/email-contact";
import { isOffboarded } from "./auth";
import { authUsersByEmail } from "./authUsers";
import { userError } from "./errors";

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

/**
 * Accounts for the admin table, newest first (04 M7, L6).
 * - A search containing "@" is an exact, indexed email lookup: the Better Auth
 *   user's email index, then the linked app row, plus unlinked legacy rows by
 *   their verified email. It returns every match in one finished page.
 * - Any other search matches name or email within each page of at most 20
 *   rows, so a page can be short; the caller keeps loading to search further.
 *   A full-text index on users would remove this (requested from the schema
 *   owner; users has no search index after Phase 1B).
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
  const role = filter.role;
  const result = await (
    role && role !== "all"
      ? ctx.db.query("users").withIndex("by_role_created", (q) => q.eq("role", role))
      : ctx.db.query("users")
  )
    .order("desc")
    .paginate({
      ...filter.paginationOpts,
      numItems: Math.max(1, Math.min(PAGE_MAX, filter.paginationOpts.numItems)),
    });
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
