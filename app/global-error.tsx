"use client";

import "./globals.css";

/**
 * Last-resort boundary for errors in the root layout or providers. It replaces
 * the whole document, so it cannot rely on providers, the navbar or Clerk.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Something went wrong</h1>
          <p className="mt-3 max-w-md text-muted-foreground">The site failed to load. Please try again in a moment.</p>
          {error.digest ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Reference: <code className="rounded bg-muted px-1.5 py-0.5 font-mono">{error.digest}</code>
            </p>
          ) : null}
          <div className="mt-8 flex gap-2">
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Try again
            </button>
            {/* A plain anchor: client navigation is unavailable when the root layout fails. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="inline-flex h-11 items-center rounded-xl border border-border px-5 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Go to the homepage
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
