"use client";
import { useState } from "react";
import Link from "next/link";
import { useMutation, usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ListingCard } from "@/components/listing-card";
import { RemoveSavedDialog } from "@/components/remove-saved-dialog";
import {
  usePublicAccount,
  AccountSignIn,
  AccountEmpty,
  AccountRoleBoundary,
  AccountLoading,
} from "@/components/public-experience/account-state";
import { errorMessage } from "@/lib/errors";
import {
  CardSkeletonGrid,
  Reveal,
} from "@/components/public-experience/motion";
const firstPage = 18;

export default function WishlistPage() {
  const { account, loading, signedIn } = usePublicAccount();
  const { results, status, loadMore } = usePaginatedQuery(
    api.saved.mine,
    account && (account.role === "tenant" || account.activeMode) && !account.accountTypePending ? {} : "skip",
    { initialNumItems: firstPage },
  );
  const remove = useMutation(api.saved.unsave),
    [pending, setPending] = useState<Id<"listings"> | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (loading) return <AccountLoading />;
  if (!signedIn) return <AccountSignIn returnTo="/account/saved" />;
  if (!account || account.accountTypePending)
    return (
      <AccountEmpty
        title="Complete your account"
        description="Choose a traveler account to save properties for later."
        action="Continue setup"
        href="/onboarding"
      />
    );
  if (account.role !== "tenant" && !account.activeMode)
    return <AccountRoleBoundary role={account.role} subject="Your wishlist" />;
  if (status === "LoadingFirstPage")
    return (
      <main className="w-account-list-page w-wishlist-page">
        <Link className="w-account-back" href="/account">
          Back to your account
        </Link>
        <header>
          <h1>Your wishlist</h1>
          <p>The properties you’ve saved for your next stay.</p>
        </header>
        <CardSkeletonGrid
          count={3}
          columns={3}
          label="Loading your wishlist…"
        />
      </main>
    );
  if (!results.length && status === "Exhausted")
    return (
      <AccountEmpty
        title="Your wishlist is empty"
        description="Tap the heart on any property to save it here for your next stay."
      />
    );
  return (
    <main className="w-account-list-page w-wishlist-page">
      <Link className="w-account-back" href="/account">
        Back to your account
      </Link>
      <header>
        <h1>Your wishlist</h1>
        <p>The properties you’ve saved for your next stay.</p>
      </header>
      <div className="w-wishlist-grid">
        {results.map((entry, index) =>
          entry.listing ? (
            // Only cards appended by "Load more" reveal; the first page is on screen at once.
            index < firstPage ? (
              <ListingCard key={entry._id} listing={entry.listing} />
            ) : (
              <Reveal key={entry._id} index={index - firstPage}>
                <ListingCard listing={entry.listing} />
              </Reveal>
            )
          ) : (
            <article className="w-wishlist-unavailable" key={entry._id}>
              <h2>Property unavailable</h2>
              <p>
                This saved property is not currently public. Keep it to check
                again later or remove it from your wishlist.
              </p>
              <button
                className="w-account-pill"
                onClick={() => {
                  setError("");
                  setPending(entry.listingId);
                }}
              >
                Remove from wishlist
              </button>
            </article>
          ),
        )}
      </div>
      {!results.length && status !== "Exhausted" && (
        <p>Load more to see the rest of your wishlist.</p>
      )}
      {(status === "CanLoadMore" || status === "LoadingMore") && (
        <button
          className="w-account-pill"
          disabled={status === "LoadingMore"}
          onClick={() => loadMore(firstPage)}
        >
          {status === "LoadingMore" ? "Loading…" : "Load more saved properties"}
        </button>
      )}
      {error && (
        <p role="alert" className="w-personal-error">
          {error}
        </p>
      )}
      <RemoveSavedDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setPending(null);
        }}
        busy={busy}
        onConfirm={() => {
          if (!pending || busy) return;
          setBusy(true);
          void remove({ tenantId: account._id, listingId: pending })
            .then(() => setPending(null))
            .catch((e) =>
              setError(errorMessage(e, "Could not update your wishlist.")),
            )
            .finally(() => setBusy(false));
        }}
      />
    </main>
  );
}
