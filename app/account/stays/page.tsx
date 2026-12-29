"use client";
import Link from "next/link";
import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { MotionText } from "@/components/public-experience/motion";
import { isPastAnswerBy, statusLabel } from "@/lib/stays";
import styles from "@/components/booking.module.css";
import {
  usePublicAccount,
  AccountSignIn,
  AccountEmpty,
  AccountRoleBoundary,
  AccountLoading,
} from "@/components/public-experience/account-state";
const date = (value: number) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
export default function StaysPage() {
  const { account, loading, signedIn } = usePublicAccount();
  const { results, status, loadMore } = usePaginatedQuery(
    api.inquiries.getMine,
    account && (account.role === "tenant" || account.activeMode) && !account.accountTypePending
      ? { as: "tenant" }
      : "skip",
    { initialNumItems: 15 },
  );
  if (loading) return <AccountLoading />;
  if (!signedIn) return <AccountSignIn returnTo="/account/stays" />;
  if (!account || account.accountTypePending)
    return (
      <AccountEmpty
        title="Complete your account"
        description="Choose a traveler account to keep track of your stay requests."
        action="Continue setup"
        href="/onboarding"
      />
    );
  if (account.role !== "tenant" && !account.activeMode)
    return <AccountRoleBoundary role={account.role} subject="Stay history" />;
  if (status === "LoadingFirstPage") return <AccountLoading />;
  if (!results.length && status === "Exhausted")
    return (
      <AccountEmpty
        title="You don’t have any stays"
        description="You haven’t sent a stay request yet. Explore our properties to find something for your next chapter."
      />
    );
  return (
    <main className="w-account-list-page">
      <Link className="w-account-back" href="/account">
        Back to your account
      </Link>
      <header>
        <h1>Your stays</h1>
        <p>
          Stay requests, special offers and the dates you’ve agreed with owners.
        </p>
      </header>
      <div className="w-stay-list">
        {results.map((stay) => (
          <article className="w-stay-card" key={stay._id}>
            <div>
              <span
                className={`w-stay-status ${styles.sentenceCase}`}
                data-status={
                  stay.status === "offered" && !isPastAnswerBy(stay)
                    ? "pending"
                    : stay.status
                }
              >
                <MotionText
                  text={
                    isPastAnswerBy(stay)
                      ? stay.origin === "offer"
                        ? "Offer expired"
                        : "Expired"
                      : statusLabel(stay.status, stay.origin)
                  }
                />
              </span>
              <h2>{stay.title}</h2>
              <p>
                {date(stay.moveIn)} to {date(stay.moveOut)}
              </p>
              <p>
                {stay.occupants} guest{stay.occupants === 1 ? "" : "s"} ·{" "}
                {stay.otherName}
              </p>
            </div>
            <Link
              className="w-account-pill"
              href={`/dashboard/inquiries/${stay._id}`}
            >
              {stay.status === "offered" && !isPastAnswerBy(stay)
                ? "Review offer"
                : "View stay details"}
            </Link>
          </article>
        ))}
      </div>
      {!results.length && status !== "Exhausted" && (
        <p className="w-account-continuation">
          Load more to see the rest of your stays.
        </p>
      )}
      {(status === "CanLoadMore" || status === "LoadingMore") && (
        <button
          className="w-account-pill"
          disabled={status === "LoadingMore"}
          onClick={() => loadMore(15)}
        >
          {status === "LoadingMore" ? "Loading…" : "Load more stays"}
        </button>
      )}
      <p className="w-stay-footnote">
        A confirmed stay reserves the dates; it is not a signed lease or a
        payment. Agree the rental arrangements directly with the owner.
      </p>
    </main>
  );
}
