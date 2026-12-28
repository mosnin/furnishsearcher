"use client";

import { useClerk, useUser } from "@clerk/react";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { safeReturnTo } from "@/lib/auth-redirect";

export function useAuthState() {
  const { isLoaded, isSignedIn, user } = useUser();
  const email = user?.primaryEmailAddress;
  return {
    isLoaded,
    isSignedIn: Boolean(isSignedIn),
    authUserId: user?.id ?? null,
    user: user
      ? {
          id: user.id,
          email: email?.emailAddress ?? "",
          emailVerified: email?.verification.status === "verified",
          name:
            user.fullName ||
            email?.emailAddress.split("@")[0] ||
            "Globe member",
          image: user.hasImage ? user.imageUrl : null,
          createdAt: user.createdAt ?? new Date(0),
          updatedAt: user.updatedAt ?? new Date(0),
        }
      : null,
  };
}
export function useCurrentAccount() {
  const { isAuthenticated } = useConvexAuth();
  return useQuery(api.users.current, isAuthenticated ? {} : "skip");
}
export async function signOutTo(path = "/") {
  const redirectUrl = safeReturnTo(path, "/");
  const clerk = (window as Window & { Clerk?: ReturnType<typeof useClerk> })
    .Clerk;
  if (clerk) await clerk.signOut({ redirectUrl });
}
