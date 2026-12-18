/**
 * User-facing text for an error thrown by a Convex function or fetch.
 * Strips the transport prefixes Convex adds ("[CONVEX M(messages:send)] [Request ID: …] Server Error",
 * "Uncaught Error:", trailing "Called by client" / stack lines) so toasts show only the message.
 */
export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  const raw =
    typeof error === "string"
      ? error
      : error && typeof error === "object" && "message" in error && typeof (error as { message: unknown }).message === "string"
        ? (error as { message: string }).message
        : "";
  if (!raw) return fallback;
  let msg = raw
    .replace(/\[CONVEX [^\]]*\]\s*/g, "")
    .replace(/\[Request ID: [^\]]*\]\s*/g, "")
    .replace(/^Server Error\s*/i, "");
  const uncaught = msg.match(/Uncaught (?:Convex)?Error:\s*([\s\S]*)/);
  if (uncaught) msg = uncaught[1];
  msg = msg.split(/\n\s*at |\n\s*Called by client/)[0].trim();
  return msg || fallback;
}
