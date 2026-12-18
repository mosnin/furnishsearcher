"use client";

import Link from "next/link";

/** Shown when a profile fails to render, including a malformed profile link. */
export default function ProfileError({ reset }: { reset: () => void }) {
  return (
    <div className="w-property-state" role="alert">
      <h1>This profile could not be loaded</h1>
      <p>Check the link, or try again in a moment.</p>
      <button className="w-black-button" type="button" onClick={reset}>
        Try again
      </button>
      <Link className="w-property-state-link" href="/search">
        Browse rentals
      </Link>
    </div>
  );
}
