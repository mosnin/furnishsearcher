import { ConvexError } from "convex/values";

/**
 * A message meant for the person using the app.
 *
 * Convex production deployments replace the message of a plain `Error` thrown
 * from a query, mutation or action with "Server Error" (04-backend-audit H1).
 * A `ConvexError` keeps its data, so every message a person should read is
 * thrown through this helper and read on the client with `errorMessage()` from
 * `lib/errors.ts`.
 *
 * The data is the message string itself, so `error.message` on the server and
 * in convex-test stays the same text it was before.
 *
 * Plain `Error` stays for internal invariants only: broken stored state,
 * provider or webhook protocol failures, server configuration, sentinel codes
 * that are caught in the same module, and guards against calling a function the
 * app does not use. `docs/errors.md` lists them.
 */
export function userError(message: string): ConvexError<string> {
  return new ConvexError(message);
}

/** True for an error built by `userError()` (or any string `ConvexError`). */
export function isUserError(error: unknown): error is ConvexError<string> {
  return error instanceof ConvexError && typeof error.data === "string";
}

/**
 * Server-side counterpart of `errorMessage()` in `lib/errors.ts`, for HTTP
 * actions that answer with JSON instead of rethrowing. A `userError` (also one
 * raised inside `ctx.runMutation`, which arrives here as a `ConvexError` whose
 * `message` carries runtime framing) gives its data; any other error is an
 * internal invariant and gives the fallback, so its text never reaches a client.
 */
export function userErrorText(error: unknown, fallback: string): string {
  return isUserError(error) && error.data.trim() ? error.data : fallback;
}
