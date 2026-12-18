"use client";

import { useLayoutEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ConvexProviderWithAuth } from "convex/react";
import { QaConvexClient } from "./fake-convex";
import { mergeFixtures } from "./fixtures";
import { QaNavigation } from "./navigation";
import { qaScreens } from "./screens";
import { seedQaSession, seedQaSignedOut } from "./session";

const fetchAccessToken = async () => "qa-fixture-token";

/** Renders one registered screen over its fixtures. Client-only by design. */
export function QaScreenRoot({ id }: { id: string }) {
  const screen = qaScreens.find((entry) => entry.id === id);
  const fixture = useMemo(
    () => mergeFixtures(screen?.fixtures ?? []),
    [screen],
  );
  const client = useMemo(() => new QaConvexClient(fixture), [fixture]);
  const signedIn = fixture.auth !== null;
  const useAuth = useMemo(
    () =>
      function useQaAuth() {
        return { isLoading: false, isAuthenticated: signedIn, fetchAccessToken };
      },
    [signedIn],
  );
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const release = fixture.auth
      ? seedQaSession(fixture.auth.user)
      : seedQaSignedOut();
    setReady(true);
    return release;
  }, [fixture]);

  if (!screen) return <QaScreenIndex missing={id} />;
  if (!ready) return null;
  return (
    <ConvexProviderWithAuth client={client.asReactClient()} useAuth={useAuth}>
      <QaNavigation path={screen.path ?? `/qa/${screen.id}`} params={screen.params}>
        {screen.render()}
      </QaNavigation>
    </ConvexProviderWithAuth>
  );
}

/** `/qa`: every registered screen, grouped by area. */
export function QaScreenIndex({ missing }: { missing?: string }) {
  return (
    <main className="furnish-ui" style={{ padding: 32, maxWidth: 880 }}>
      <h1>QA fixture screens</h1>
      {missing ? <p role="alert">No screen is registered as “{missing}”.</p> : null}
      <p>
        Real pages over canned Convex data. Add screens in
        lib/qa/screens/&lt;area&gt;.tsx; see docs/qa-fixtures.md.
      </p>
      <ul>
        {qaScreens.map((screen) => (
          <li key={screen.id}>
            <Link href={`/qa/${screen.id}`}>{screen.id}</Link> {screen.title}
          </li>
        ))}
      </ul>
    </main>
  );
}
