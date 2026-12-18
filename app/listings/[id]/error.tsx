"use client";

import Link from "next/link";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/** Shown when the listing page fails to render. The error text is never shown. */
export default function ListingError({ reset }: ErrorProps) {
  return (
    <div className="public-detail w-property">
      <div className="w-property-state" role="alert">
        <h1>This rental could not be loaded</h1>
        <p>
          Something went wrong on our side. Try again, or keep browsing other
          monthly stays.
        </p>
        <button className="w-black-button" type="button" onClick={reset}>
          Try again
        </button>
        <Link className="w-property-state-link" href="/search">
          Browse rentals
        </Link>
      </div>
    </div>
  );
}
