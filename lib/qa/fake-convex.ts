import type { ConvexReactClient } from "convex/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import {
  resolveFixture,
  type QaMergedFixture,
  type QaResolution,
} from "./fixtures";

type Kind = "query" | "mutation" | "action";
type Args = Record<string, unknown>;

/**
 * A stand-in for `ConvexReactClient` that answers from QA fixtures, so the real
 * `useQuery`, `usePaginatedQuery`, `useQueries`, `useMutation`, `useAction`,
 * `useConvex().query` and `ConvexProviderWithAuth` work unchanged.
 *
 * convex@1.48's React hooks only use this surface of the client:
 * `watchQuery(query, args)` -> `{ onUpdate, localQueryResult, journal }`
 * (`usePaginatedQuery` is built on `watchQuery` with `paginationOpts` args),
 * `mutation`, `action`, `query`, `setAuth`, `clearAuth`, `connectionState`,
 * `subscribeToConnectionState` and `logger`. Results never change, so watches
 * never fire `onUpdate`.
 */
export class QaConvexClient {
  readonly address = "https://qa-fixtures.invalid";
  readonly url = this.address;
  /** Every `kind name` the screen asked for, for debugging fixtures. */
  readonly seen = new Set<string>();
  readonly missing = new Set<string>();
  // Answers are cached per call so a query result keeps its identity across
  // renders, as it does in the real client.
  private readonly cache = new Map<string, QaResolution>();
  readonly logger = {
    log: () => undefined,
    logVerbose: () => undefined,
    warn: (...args: unknown[]) => console.warn(...args),
    error: (...args: unknown[]) => console.error(...args),
  };

  constructor(private readonly fixture: QaMergedFixture) {}

  /** Whether the fixture has a signed-in user (drives `useConvexAuth`). */
  get authenticated() {
    return this.fixture.auth !== null;
  }

  private answer(kind: Kind, reference: unknown, args: Args | undefined) {
    const name = getFunctionName(
      reference as FunctionReference<"query" | "mutation" | "action">,
    );
    const callArgs = args ?? {};
    const key = `${kind} ${name}`;
    this.seen.add(key);
    const cacheKey = `${key} ${JSON.stringify(callArgs)}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;
    const resolution = resolveFixture(this.fixture.results, name, callArgs);
    this.cache.set(cacheKey, resolution);
    if (resolution.kind === "missing") {
      if (!this.missing.has(key)) {
        this.missing.add(key);
        // A missing query leaves the screen loading, so it is an error (listed
        // in scripts/qa/shot.cjs reports). A missing mutation or action is
        // usually fire-and-forget telemetry and resolves to null.
        if (kind === "query")
          console.error(
            `[qa] no fixture for ${key} ${JSON.stringify(callArgs)} (stays loading)`,
          );
        else
          console.warn(
            `[qa] no fixture for ${key} ${JSON.stringify(callArgs)} (resolves to null)`,
          );
      }
    }
    return resolution;
  }

  watchQuery(query: unknown, args?: Args) {
    const resolution = this.answer("query", query, args);
    return {
      onUpdate: () => () => undefined,
      journal: () => undefined,
      localQueryResult: () => {
        if (resolution.kind === "value") return resolution.value;
        if (resolution.kind === "error")
          throw new ConvexError(resolution.message);
        return undefined;
      },
    };
  }

  watchPaginatedQuery(): never {
    throw new Error(
      "[qa] usePaginatedQuery_experimental is not supported by the QA client",
    );
  }

  private settle(kind: Kind, reference: unknown, args?: Args) {
    const resolution = this.answer(kind, reference, args);
    if (resolution.kind === "error")
      return Promise.reject(new ConvexError(resolution.message));
    if (resolution.kind === "loading") return new Promise<never>(() => {});
    return Promise.resolve(
      resolution.kind === "value" ? resolution.value : null,
    );
  }

  query(reference: unknown, args?: Args) {
    return this.settle("query", reference, args);
  }

  mutation(reference: unknown, args?: Args) {
    return this.settle("mutation", reference, args);
  }

  action(reference: unknown, args?: Args) {
    return this.settle("action", reference, args);
  }

  setAuth(_fetchToken: unknown, onChange?: (authenticated: boolean) => void) {
    // Report the fixture's auth state as the backend's answer, asynchronously
    // like the real client.
    queueMicrotask(() => onChange?.(this.authenticated));
  }

  clearAuth() {}

  connectionState() {
    return {
      hasInflightRequests: false,
      isWebSocketConnected: true,
      timeOfOldestInflightRequest: null,
      hasEverConnected: true,
      connectionCount: 1,
      connectionRetries: 0,
      inflightMutations: 0,
      inflightActions: 0,
    };
  }

  subscribeToConnectionState() {
    return () => undefined;
  }

  close() {
    return Promise.resolve();
  }

  /** The fake typed as the real client, for `ConvexProvider` props. */
  asReactClient(): ConvexReactClient {
    return this as unknown as ConvexReactClient;
  }
}
