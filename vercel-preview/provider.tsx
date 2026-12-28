"use client";

import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import { ClerkProvider, useAuth, useUser } from "@clerk/react";
import { ConvexProviderWithAuth, type ConvexReactClient } from "convex/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import { readCatalog } from "./catalog";
import { publishableKey } from "./identity";
import data from "./public-demo.json";

type User = NonNullable<ReturnType<typeof useUser>["user"]>;
type Args = Record<string, unknown>;
const noop = () => {};
const unavailable = () =>
  Promise.reject(
    new ConvexError("This action is unavailable. No information was sent."),
  );
const listingIds = new Set(data.listings.map((row) => row._id));

// These are the signed-in user's own presentation preferences. They confer no
// privileges, and cannot grant admin, host verification or access to other users.
function preferences(user: User | null | undefined) {
  const { accountType, savedHomes, displayName } = user?.unsafeMetadata ?? {};
  return {
    role:
      accountType === "landlord" || accountType === "tenant"
        ? accountType
        : null,
    name:
      typeof displayName === "string" ? displayName.trim().slice(0, 80) : "",
    saved: Array.isArray(savedHomes)
      ? Array.from(
          new Set(
            savedHomes.filter(
              (id): id is string =>
                typeof id === "string" && listingIds.has(id),
            ),
          ),
        )
      : [],
  };
}

function publicCatalog(user: User | null | undefined) {
  let { role, saved, name } = preferences(user);
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  let profile = user
    ? {
        _id: user.id,
        authUserId: user.id,
        name: name || user.fullName || email.split("@")[0],
        email,
        avatar: user.hasImage ? user.imageUrl : undefined,
        role: role ?? "tenant",
        accountTypePending: !role,
        createdAt: user.createdAt?.getTime() ?? 0,
      }
    : null;
  const listeners = new Set<() => void>();
  const cache = new Map<string, unknown>();
  // The SDK can replace its user object before an update promise resolves.
  // Keep one query store per user and notify the existing subscribers.
  function refresh(updated: User) {
    if (updated.id !== user?.id || !profile) return;
    user = updated;
    const next = preferences(updated);
    const updatedName = next.name || updated.fullName || email.split("@")[0];
    if (
      next.role === role &&
      profile.name === updatedName &&
      next.saved.join() === saved.join()
    )
      return;
    role = next.role;
    saved = next.saved;
    profile = {
      ...profile,
      role: role ?? "tenant",
      accountTypePending: !role,
      name: updatedName,
    };
    for (const key of cache.keys()) {
      if (key.startsWith('["users:current"') || key.startsWith('["saved:'))
        cache.delete(key);
    }
    for (const notify of listeners) notify();
  }
  const savedRows = () =>
    saved.map((id) => ({
      _id: id,
      listingId: id,
      listing: data.listings.find((item) => item._id === id),
    }));
  const read = (ref: FunctionReference<"query">, args: Args = {}) => {
    const name = getFunctionName(ref);
    const key = JSON.stringify([name, args]);
    if (!cache.has(key)) {
      if (cache.size >= 400) cache.clear();
      const result = () => {
        switch (name) {
          case "users:current":
            return profile;
          case "saved:isSaved":
            return saved.includes(String(args.listingId));
          case "saved:summary":
            return {
              count: saved.length,
              hasMore: false,
              recent: savedRows().slice(0, 4),
            };
          case "saved:mine": {
            const rows = savedRows();
            const opts = args.paginationOpts as {
              numItems?: number;
              cursor?: string | null;
            };
            const start = Number(opts?.cursor) || 0;
            const page = rows.slice(start, start + (opts?.numItems ?? 18));
            return {
              page,
              isDone: start + page.length >= rows.length,
              continueCursor: String(start + page.length),
            };
          }
          case "savedSearches:getByUser":
          case "housingRequests:getByUser":
            return [];
          case "listingPerformance:report": {
            const now = Date.now(),
              end = (Math.floor(now / 86400000) + 1) * 86400000;
            return {
              rows: [],
              start: end - 30 * 86400000,
              end,
              generatedAt: now,
              startedAt: null,
              phoneStartedAt: null,
              unmatchedStartedAt: null,
            };
          }
          case "ownerTasks:account":
            return { tasks: [] };
          case "travelerDashboard:account": {
            const now = Date.now(),
              day = Math.floor(now / 86400000) * 86400000;
            return { day, checkedAt: now, nextDay: day + 86400000, tasks: [] };
          }
          case "inbox:summary":
            return { ready: true, unread: 0, total: 0, recent: [] };
          case "notifications:unreadCount":
            return 0;
          default:
            return readCatalog(name, args);
        }
      };
      cache.set(key, result());
    }
    return cache.get(key);
  };
  const client = {
    watchQuery(ref: FunctionReference<"query">, args: Args) {
      return {
        onUpdate(notify: () => void) {
          listeners.add(notify);
          return () => listeners.delete(notify);
        },
        journal: () => undefined,
        localQueryResult: () => read(ref, args),
      };
    },
    query: async (ref: FunctionReference<"query">, args: Args) =>
      read(ref, args),
    async mutation(ref: FunctionReference<"mutation">, args: Args) {
      const method = getFunctionName(ref);
      if (
        method === "listingPerformance:observe" ||
        method === "marketInsights:recordSearch"
      )
        return null;
      if (!user || !profile) return unavailable();
      const current = user;
      const update = async (change: Record<string, unknown>) => {
        const updated = await current.update({
          unsafeMetadata: { ...current.unsafeMetadata, ...change },
        });
        refresh(updated);
        return null;
      };
      if (method === "users:ensureCurrent")
        return { user: profile, status: role ? "ready" : "pending_type" };
      if (
        method === "users:updateRole" &&
        args.userId === user.id &&
        !role &&
        (args.role === "tenant" || args.role === "landlord")
      )
        return update({ accountType: args.role });
      if (
        method === "users:updateProfile" &&
        args.userId === user.id &&
        typeof args.displayName === "string"
      )
        return update({ displayName: args.displayName.trim().slice(0, 80) });
      if (
        (method === "saved:save" || method === "saved:unsave") &&
        role === "tenant" &&
        args.tenantId === user.id &&
        typeof args.listingId === "string" &&
        listingIds.has(args.listingId)
      ) {
        const ids = preferences(user).saved.filter(
          (id) => id !== args.listingId,
        );
        if (method === "saved:save") ids.unshift(args.listingId);
        return update({ savedHomes: ids });
      }
      return unavailable();
    },
    action: unavailable,
    clearAuth: noop,
    setAuth(
      fetchToken: () => Promise<string | null>,
      status: (active: boolean) => void,
    ) {
      void fetchToken().then(
        (token) => status(Boolean(token)),
        () => status(false),
      );
    },
    logger: { log: noop, logVerbose: noop, warn: noop, error: noop },
    subscribeToConnectionState: () => noop,
    connectionState: () => ({
      hasInflightRequests: false,
      isWebSocketConnected: false,
    }),
    close: async () => {},
  } as unknown as ConvexReactClient;
  return { client, refresh };
}

function usePreviewAuth() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const fetchAccessToken = useCallback(() => getToken(), [getToken]);
  return {
    isAuthenticated: Boolean(isSignedIn),
    isLoading: !isLoaded,
    fetchAccessToken,
  };
}
function CatalogProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  const prefs = JSON.stringify(preferences(user));
  const store = useMemo(() => publicCatalog(user), [user?.id]);
  useEffect(() => {
    if (user) store.refresh(user);
  }, [store, user, prefs]);
  return (
    <ConvexProviderWithAuth client={store.client} useAuth={usePreviewAuth}>
      {children}
    </ConvexProviderWithAuth>
  );
}
export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider
      publishableKey={publishableKey}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      afterSignOutUrl="/"
    >
      <style>
        {
          "vercel-live-feedback{display:none!important;visibility:hidden!important;pointer-events:none!important}"
        }
      </style>
      <CatalogProvider>{children}</CatalogProvider>
    </ClerkProvider>
  );
}
