import { intentChips, intentToParams, parseIntent } from "@/lib/intent";
import { apiError, baseUrl, json, options } from "../_lib";

export const OPTIONS = options;

const MAX_Q = 300;

/**
 * GET /api/v1/intent?q=<free text>
 * Pure: parses a natural-language stay description into a SearchIntent. No backend calls.
 */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (!q) return apiError(400, "invalid_query", "Query parameter `q` is required.");
  if (q.length > MAX_Q) return apiError(400, "invalid_query", `Query parameter \`q\` must be at most ${MAX_Q} characters.`);
  const intent = parseIntent(q);
  return json(
    {
      intent,
      chips: intentChips(intent).map((c) => ({ key: c.key, label: c.label })),
      searchUrl: `${baseUrl(req)}/search?${intentToParams(intent).toString()}`,
    },
    { cache: "public, s-maxage=3600, stale-while-revalidate=86400" }
  );
}
