"use client";

import Link from "next/link";
import { PublicFrame } from "@/components/public-page";

/**
 * Error boundary for public routes. It never shows the error text: server
 * errors carry only a digest in production, and client errors can contain
 * internal details. The digest lets support match the server log.
 */
export default function RouteError({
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
    <PublicFrame>
      <main className="w-status-page">
        <h1>Something went wrong</h1>
        <p>This page did not load. Try again, or come back in a moment.</p>
        <div className="w-status-actions">
          <button type="button" className="w-black-button" onClick={() => retry()}>
            Try again
          </button>
          <Link className="w-outline-button" href="/">
            Go to the homepage
          </Link>
        </div>
        {digest && <code>Reference {digest}</code>}
      </main>
    </PublicFrame>
  );
}
