"use client";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { authClient } from "@/lib/auth-client";

/**
 * Sign-in state from the Better Auth session cookie. `authUserId` is the Better Auth
 * user id (the Convex identity subject); use `useCurrentAccount()` for the app user.
 */
export function useAuthState() {
  const { data, isPending } = authClient.useSession();
  return {
    isLoaded: !isPending,
    isSignedIn: Boolean(data?.user),
    authUserId: data?.user.id ?? null,
    user: data?.user ?? null,
  };
}

/**
 * The signed-in app account (`api.users.current`). `undefined` while loading or while
 * Convex has no token yet, `null` once signed in without a set-up account.
 */
export function useCurrentAccount() {
  const { isAuthenticated } = useConvexAuth();
  return useQuery(api.users.current, isAuthenticated ? {} : "skip");
}

/** Signs out everywhere in this browser, then leaves the page. */
export async function signOutTo(path = "/") {
  await authClient.signOut();
  window.location.assign(path);
}
