import type { PaginationOptions, PaginationResult } from "convex/server";

/**
 * Paginated queries that read one of two indexes (say, a full-text index once
 * a backfill completes and an ordinary index before) tag the cursors of one
 * path with a prefix, so a cursor issued by the other path restarts the
 * current path from its first page instead of failing.
 *
 * The client hands back every cursor the server issued: `continueCursor`, and
 * after a page split `splitCursor` as both `cursor` and `endCursor`
 * (convex/react usePaginatedQuery). All three are tagged on the way out and
 * read through `pathOptions` on the way in, so no tagged cursor ever reaches
 * `paginate` and no cursor of the other path is used.
 */
export function pathOptions(
  opts: PaginationOptions,
  prefix: string,
  tagged: boolean,
): PaginationOptions {
  const own = (cursor: string | null | undefined) => {
    if (!cursor) return null;
    const isTagged = cursor.startsWith(prefix);
    if (tagged) return isTagged ? cursor.slice(prefix.length) : null;
    return isTagged ? null : cursor;
  };
  const { endCursor, ...rest } = opts;
  const end = own(endCursor);
  return { ...rest, cursor: own(opts.cursor), ...(end ? { endCursor: end } : {}) };
}

/** Tags the cursors of a page read on the tagged path. */
export function tagCursors<T>(result: PaginationResult<T>, prefix: string): PaginationResult<T> {
  return {
    ...result,
    continueCursor: result.continueCursor ? `${prefix}${result.continueCursor}` : "",
    ...(result.splitCursor ? { splitCursor: `${prefix}${result.splitCursor}` } : {}),
  };
}
