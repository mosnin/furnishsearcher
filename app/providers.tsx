"use client";

import { ClerkProvider, useAuth } from "@clerk/nextjs";
import { ConvexReactClient, useConvexAuth, useMutation } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ReactNode, useEffect, useRef } from "react";
import { api } from "@/convex/_generated/api";

const convex = new ConvexReactClient(
  process.env.NEXT_PUBLIC_CONVEX_URL ?? "https://placeholder.convex.cloud"
);

/** Ensures every signed-in Clerk user has a Convex `users` row, synced from the JWT. */
function UserSync() {
  const { isAuthenticated } = useConvexAuth();
  const store = useMutation(api.users.store);
  const done = useRef(false);
  useEffect(() => {
    if (!isAuthenticated || done.current) return;
    done.current = true;
    const ref = typeof window !== "undefined" ? window.localStorage.getItem("ref_code") ?? undefined : undefined;
    store({ referralCode: ref }).catch(() => {
      done.current = false;
    });
  }, [isAuthenticated, store]);
  return null;
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        <UserSync />
        {children}
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
