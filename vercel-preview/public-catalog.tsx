"use client";

import { type ReactNode } from "react";
import { ConvexProviderWithAuth, type ConvexReactClient } from "convex/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import { readCatalog } from "./catalog";
import previousLinks from "./previous-links.json";

const fallbackIds = new Map(
  Object.entries(previousLinks).map(([original, current]) => [
    current,
    original,
  ]),
);
function read(name: string, args: Record<string, unknown>) {
  return readCatalog(
    name,
    Object.fromEntries(
      Object.entries(args).map(([key, value]) => [
        key,
        typeof value === "string" ? (fallbackIds.get(value) ?? value) : value,
      ]),
    ),
  );
}

const noop = () => {};
const fail = () =>
  Promise.reject(
    new ConvexError(
      "The account service is temporarily unavailable. Please try again later.",
    ),
  );
const noToken = async () => null;
function signedOut() {
  return {
    isAuthenticated: false,
    isLoading: false,
    fetchAccessToken: noToken,
  };
}
const catalog = {
  watchQuery(ref: FunctionReference<"query">, args: Record<string, unknown>) {
    const result = read(getFunctionName(ref), args);
    return {
      onUpdate: () => noop,
      localQueryResult: () => result,
      journal: noop,
    };
  },
  query: async (
    ref: FunctionReference<"query">,
    args: Record<string, unknown>,
  ) => read(getFunctionName(ref), args),
  mutation: fail,
  action: fail,
  clearAuth: noop,
  setAuth: noop,
  logger: { log: noop, logVerbose: noop, warn: noop, error: noop },
  subscribeToConnectionState: () => noop,
  connectionState: () => ({
    hasInflightRequests: false,
    isWebSocketConnected: false,
  }),
  close: async () => {},
} as unknown as ConvexReactClient;

export function PublicCatalog({ children }: { children: ReactNode }) {
  return (
    <ConvexProviderWithAuth client={catalog} useAuth={signedOut}>
      {children}
    </ConvexProviderWithAuth>
  );
}
