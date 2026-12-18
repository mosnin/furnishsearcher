import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { api } from "../../convex/_generated/api";

type SearchRef = typeof api.search.listings;
type SearchArgs = Omit<FunctionArgs<SearchRef>, "paginationOpts">;

/**
 * First page of the public search (search.listings), which replaced the
 * unpaginated legacy listings.search query.
 */
export async function searchPage(
  t: {
    query: (
      ref: SearchRef,
      args: FunctionArgs<SearchRef>,
    ) => Promise<FunctionReturnType<SearchRef>>;
  },
  args: SearchArgs = {},
) {
  return (
    await t.query(api.search.listings, {
      ...args,
      paginationOpts: { cursor: null, numItems: 50 },
    })
  ).page;
}
