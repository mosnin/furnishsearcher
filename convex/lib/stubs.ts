import { userError } from "./errors";

/**
 * Phase 1B placeholders (00-plan 1B). A stub keeps its final signature and
 * either returns an empty, typed result or throws this user error. Each owning
 * area replaces its stubs in Phase 2; `grep -rn notAvailable convex` lists what
 * is left.
 */
export const NOT_AVAILABLE = "Not available yet.";

export function notAvailable(): never {
  throw userError(NOT_AVAILABLE);
}

export const emptyPage = { page: [], isDone: true, continueCursor: "" } as const;
