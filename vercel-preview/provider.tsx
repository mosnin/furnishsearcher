"use client";

import { type ReactNode, useEffect, useState } from "react";
import { ClerkProvider, useAuth } from "@clerk/react";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { publishableKey } from "./identity";
import { PublicCatalog } from "./public-catalog";

const url = "https://greedy-koala-657.convex.cloud";
const client = new ConvexReactClient(url);

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    // Keep public browsing available if the temporary deployment expires.
    // Account writes must only ever go to the live, authenticated backend.
    let stopped = false;
    const check = async () => {
      if (client.connectionState().isWebSocketConnected) return;
      try {
        const response = await fetch(url + "/api/query", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: "geo:indexStatus", args: {} }),
        });
        if (
          !stopped &&
          !response.ok &&
          /DeploymentDisabled|DeploymentNotFound|DeploymentIsPaused/i.test(
            await response.text(),
          )
        ) {
          setOffline(true);
        }
      } catch {
        // A transient connectivity failure is handled by Convex's reconnect loop.
      }
    };
    const timer = setTimeout(check, 3500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);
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
      {offline ? (
        <PublicCatalog>{children}</PublicCatalog>
      ) : (
        <ConvexProviderWithClerk client={client} useAuth={useAuth}>
          {children}
        </ConvexProviderWithClerk>
      )}
    </ClerkProvider>
  );
}
