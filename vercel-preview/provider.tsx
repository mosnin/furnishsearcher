"use client";
import { useMemo, type ReactNode } from "react";
import { ConvexProviderWithAuth, type ConvexReactClient } from "convex/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import { readCatalog } from "@/vercel-preview/catalog";

type Args = Record<string, unknown>;
const readOnly = () => Promise.reject(new ConvexError(
  "This demo is read-only. No information was sent."
));
const noop = () => {};
const anonymous = {isAuthenticated:false, isLoading:false, fetchAccessToken:async () => null};
const useAnonymous = () => anonymous;

// This provider has no network transport, session, account or storage.
// Stable snapshots keep React's external-store subscriptions consistent.
function publicCatalog() {
  const cache = new Map<string,unknown>();
  const read = (ref: FunctionReference<"query">, args: Args = {}) => {
    const name = getFunctionName(ref);
    const key = JSON.stringify([name,args]);
    if (!cache.has(key)) {
      if (cache.size >= 400) cache.clear();
      cache.set(key,readCatalog(name,args));
    }
    return cache.get(key);
  };
  return {
    watchQuery(ref:FunctionReference<"query">,args:Args) {
      const result = read(ref,args);
      return {onUpdate:()=>noop, journal:()=>undefined, localQueryResult:()=>result};
    },
    query: async (ref:FunctionReference<"query">,args:Args) => read(ref,args),
    mutation(ref:FunctionReference<"mutation">) {
      const name = getFunctionName(ref);
      if (name==="listingPerformance:observe" || name==="marketInsights:recordSearch") {
        return Promise.resolve(null);
      }
      return readOnly();
    },
    action: readOnly, clearAuth: noop, setAuth: noop,
    logger: {log:noop,logVerbose:noop,warn:noop,error:noop},
    subscribeToConnectionState:()=>noop,
    connectionState:()=>({hasInflightRequests:false,isWebSocketConnected:false}),
    close:async()=>{}
  } as unknown as ConvexReactClient;
}
export function ConvexClientProvider({children}:{children:ReactNode}) {
  const client=useMemo(publicCatalog,[]);
  return <ConvexProviderWithAuth client={client} useAuth={useAnonymous}>{children}</ConvexProviderWithAuth>;
}
