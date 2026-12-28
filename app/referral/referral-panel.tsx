"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import { NumberPop } from "@/components/public-experience/motion";
import { errorMessage } from "@/lib/errors";

const STATUS: Record<Doc<"referrals">["status"], string> = {
  code_created: "Pending",
  signed_up: "Signed up",
  converted: "Converted",
};

export function ReferralPanel() {
  const { isSignedIn, isLoaded } = useAuthState();
  const account = useCurrentAccount();
  const stats = useQuery(api.referrals.getReferralStats, account?._id ? { userId: account._id } : "skip");
  const getOrCreateCode = useMutation(api.referrals.getOrCreateCode);
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!isLoaded || (isSignedIn && (account === undefined || (account && stats === undefined)))) {
    return (
      <div className="w-form-panel w-referral-loading" role="status" aria-label="Loading your invitation link">
        <span className="t-skeleton" />
        <span className="t-skeleton" />
      </div>
    );
  }

  if (isSignedIn && !account) {
    return (
      <div className="w-form-panel w-form-done">
        <h3>Finish setting up your account</h3>
        <p>Your invitation link is available once your account setup is complete.</p>
        <div className="public-content-actions">
          <Link className="w-black-button" href="/onboarding?redirect=%2Freferral">
            Finish setup
          </Link>
        </div>
      </div>
    );
  }

  if (!isSignedIn || !account) {
    return (
      <div className="w-form-panel w-form-done">
        <h3>Sign in to get your link</h3>
        <p>Create an account or sign in to start inviting people.</p>
        <div className="public-content-actions">
          <Link className="w-black-button" href="/sign-up?redirect=%2Freferral">
            Create an account
          </Link>
          <Link className="w-outline-button" href="/sign-in?redirect=%2Freferral">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  const link = stats?.code && typeof window !== "undefined" ? `${window.location.origin}/referral/join?ref=${stats.code}` : null;

  const create = async () => {
    setCreating(true);
    try {
      await getOrCreateCode({ userId: account._id });
      toast.success("Your invitation link is ready.");
    } catch (error) {
      toast.error(errorMessage(error, "Could not create your link. Please try again."));
    } finally {
      setCreating(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Link copied.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy the link. Select it and copy it instead.");
    }
  };

  const share = async () => {
    if (!link) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Join Getaway", text: "Find furnished monthly rentals or list your property on Getaway.", url: link });
      } catch {
        // The person closed the share sheet.
      }
    } else {
      await copy();
    }
  };

  return (
    <div className="w-referral">
      <div className="w-form-panel">
        {!link ? (
          <div className="w-form-done">
            <p>Create a personal link to share. It stays the same each time you come back.</p>
            <button type="button" className="w-black-button" onClick={create} disabled={creating}>
              {creating ? "Creating…" : "Create my link"}
            </button>
          </div>
        ) : (
          <div className="w-form">
            <label className="ds-field">
              <span>Your link</span>
              <input className="ds-input w-referral-link" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
            </label>
            <div className="public-content-actions">
              <button type="button" className="w-black-button" onClick={share}>
                Share link
              </button>
              <button type="button" className="w-outline-button" onClick={copy}>
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
            <p className="w-form-hint">
              Your code: <strong>{stats?.code}</strong>
            </p>
          </div>
        )}
      </div>
      <aside className="w-referral-stats" aria-label="Your referrals">
        <div>
          <strong>
            <NumberPop value={stats?.totalReferrals ?? 0} />
          </strong>
          <span>Joined from your link</span>
        </div>
        {stats && stats.referrals.length > 0 && (
          <ul>
            {stats.referrals.slice(0, 5).map((referral) => (
              <li key={referral._id}>
                <span>{new Date(referral.createdAt).toLocaleDateString()}</span>
                <span>{STATUS[referral.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
