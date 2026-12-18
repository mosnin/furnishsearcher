/**
 * QA fixture files (`tests/fixtures/qa/<area>/*.json`). See docs/qa-fixtures.md.
 *
 * - `auth`: the signed-in Better Auth user, or `null`/absent for a signed-out
 *   visitor. The app account itself comes from the `users:current` result.
 * - `results`: Convex function name (`"module:function"`, as `getFunctionName`
 *   gives it, e.g. `"inbox:summary"` or `"lib/foo:bar"`) to the value the query,
 *   mutation or action returns. A value can also be
 *   - `{ "$cases": [{ "args": {...}, "result": ... }], "$default": ... }` to
 *     answer by arguments (a case matches when every key it lists is equal);
 *   - `{ "$error": "text" }` to fail like a `userError("text")`;
 *   - `{ "$loading": true }` to stay loading (`undefined`).
 *   A paginated query (its arguments carry `paginationOpts`) may be given a plain
 *   array, which becomes one finished page.
 */
export type QaAuthUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  emailVerified?: boolean;
};

export type QaFixture = {
  auth?: { user: QaAuthUser } | null;
  results?: Record<string, unknown>;
};

export type QaMergedFixture = {
  auth: { user: QaAuthUser } | null;
  results: Record<string, unknown>;
};

/** Later fixtures win, key by key; the last `auth` given wins. */
export function mergeFixtures(fixtures: QaFixture[]): QaMergedFixture {
  let auth: QaMergedFixture["auth"] = null;
  const results: Record<string, unknown> = {};
  for (const fixture of fixtures) {
    if (fixture.auth !== undefined) auth = fixture.auth;
    Object.assign(results, fixture.results ?? {});
  }
  return { auth, results };
}

export type QaResolution =
  | { kind: "value"; value: unknown }
  | { kind: "error"; message: string }
  | { kind: "loading" }
  | { kind: "missing" };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const sameJson = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

function caseMatches(expected: unknown, args: Record<string, unknown>) {
  if (!isObject(expected)) return false;
  return Object.entries(expected).every(([key, value]) =>
    sameJson(args[key], value),
  );
}

/** Finds the canned answer for one call. Pure, so it is unit tested. */
export function resolveFixture(
  results: Record<string, unknown>,
  name: string,
  args: Record<string, unknown>,
): QaResolution {
  if (!Object.prototype.hasOwnProperty.call(results, name))
    return { kind: "missing" };
  let value = results[name];
  if (isObject(value) && Array.isArray(value.$cases)) {
    const match = (value.$cases as unknown[]).find(
      (entry) => isObject(entry) && caseMatches(entry.args, args),
    );
    if (match) value = (match as { result?: unknown }).result;
    else if ("$default" in value) value = value.$default;
    else return { kind: "missing" };
  }
  if (isObject(value) && typeof value.$error === "string")
    return { kind: "error", message: value.$error };
  if (isObject(value) && value.$loading === true) return { kind: "loading" };
  if (Array.isArray(value) && isObject(args.paginationOpts))
    return {
      kind: "value",
      value: { page: value, isDone: true, continueCursor: "qa-end" },
    };
  return { kind: "value", value: value ?? null };
}
