/**
 * The text to show a person for a failed call.
 *
 * - A `ConvexError` (thrown on the server through `userError()` in
 *   `convex/lib/errors.ts`) carries its message in `data`, also in production.
 * - Any other error that came back from a Convex function is an internal
 *   failure. Production redacts it to "Server Error" and development adds a
 *   request id and a stack, so neither is shown: the caller's fallback is.
 * - A plain client-side `Error` (for example a form check in `lib/search.ts`)
 *   shows its own message.
 */
export function errorMessage(error: unknown, fallback: string): string {
  const data = convexErrorData(error);
  if (data !== undefined) {
    if (typeof data === "string" && data.trim()) return data;
    if (
      data &&
      typeof data === "object" &&
      typeof (data as { message?: unknown }).message === "string" &&
      (data as { message: string }).message.trim()
    )
      return (data as { message: string }).message;
    return fallback;
  }
  if (!(error instanceof Error) || !error.message) return fallback;
  if (fromConvexServer(error.message)) return fallback;
  return error.message;
}

// `ConvexError` marks itself with this symbol, which survives duplicate copies
// of the `convex` package (an `instanceof` check would not).
const CONVEX_ERROR = Symbol.for("ConvexError");

function convexErrorData(error: unknown): unknown {
  if (
    error &&
    typeof error === "object" &&
    (CONVEX_ERROR in error || (error as { name?: unknown }).name === "ConvexError") &&
    "data" in error
  )
    return (error as { data: unknown }).data;
  return undefined;
}

function fromConvexServer(message: string) {
  return (
    message.startsWith("[CONVEX ") ||
    message.startsWith("[Request ID:") ||
    message === "Server Error"
  );
}
