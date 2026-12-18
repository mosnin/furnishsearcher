"use client";

import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

/**
 * The signed-in user's Convex profile.
 * `user` is undefined while loading, null when signed out or not yet synced.
 */
export function useCurrentUser() {
  const { isLoading: authLoading, isAuthenticated } = useConvexAuth();
  const user = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const isLoading = authLoading || (isAuthenticated && user === undefined);
  return {
    user: isAuthenticated ? user ?? (isLoading ? undefined : null) : authLoading ? undefined : null,
    isLoading,
    isAuthenticated,
  };
}
