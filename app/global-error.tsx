"use client";

import "./globals.css";
import "@/components/ui-system/generated-tokens-v2.css";
import "@/components/ui-system/styles.css";
import "@/components/ui-system/public.css";
import "@/components/public-experience/experience.css";
import "@/components/ui-system/motion.css";
import { Brand } from "@/components/brand";

/**
 * Last-resort boundary for errors in the root layout or its providers. It
 * replaces the whole document, so it renders without providers, the navbar or
 * client navigation, and uses plain links.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest =
    error && typeof error === "object" && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : null;
  return (
    <html lang="en">
      <body className="furnish-ui">
        <title>Something went wrong | Getaway</title>
        <div className="public-content">
          <main className="w-status-page w-status-page--bare">
            <Brand size={34} />
            <h1>Something went wrong</h1>
            <p>Getaway did not load. Try again, or come back in a moment.</p>
            <div className="w-status-actions">
              <button type="button" className="w-black-button" onClick={() => retry()}>
                Try again
              </button>
              {/* A plain anchor: client navigation is unavailable when the root layout fails. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a className="w-outline-button" href="/">
                Go to the homepage
              </a>
            </div>
            {digest && <code>Reference {digest}</code>}
          </main>
        </div>
      </body>
    </html>
  );
}
