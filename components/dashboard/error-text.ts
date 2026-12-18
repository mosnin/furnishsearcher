import { errorMessage } from "../../lib/errors";

export const DASHBOARD_ERROR_FALLBACK =
  "Something went wrong on our side. Try again, or open another page from the menu.";

/**
 * The sentence the dashboard error boundary shows. Only a `userError` from
 * Convex (a `ConvexError`) is person-facing; any other thrown value, such as a
 * render bug's TypeError or a redacted Convex server error, shows the fixed
 * fallback. Next passes the thrown value as-is, so it may not be an `Error`.
 */
export function dashboardErrorText(error: unknown) {
  const isUserError =
    !!error &&
    typeof error === "object" &&
    (Symbol.for("ConvexError") in error ||
      (error as { name?: unknown }).name === "ConvexError");
  return isUserError
    ? errorMessage(error, DASHBOARD_ERROR_FALLBACK)
    : DASHBOARD_ERROR_FALLBACK;
}
