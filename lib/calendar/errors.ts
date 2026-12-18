import { ConvexError } from "convex/values";

/**
 * Messages from this error type are written by us and safe to show to an owner.
 *
 * It is a `ConvexError` (like `userError()` in `convex/lib/errors.ts`) because
 * `calendarFeeds.add` throws it straight to the browser: a plain `Error` would
 * reach production clients as "Server Error" (docs/errors.md).
 */
export class CalendarImportError extends ConvexError<string> {
  constructor(message: string) {
    super(message);
  }
}
