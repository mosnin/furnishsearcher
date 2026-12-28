"use client";
import { useClerk } from "@clerk/react";
import Link from "next/link";
import { useAuthState, signOutTo } from "@/components/auth/use-account";

export default function SecurityPage() {
  const { user } = useAuthState();
  const clerk = useClerk();
  return (
    <main className="w-account-list-page">
      <Link href="/account" className="w-account-back">
        Back to your account
      </Link>
      <header>
        <h1>Login and security</h1>
        <p>{user?.email}</p>
      </header>
      <div className="w-account-grid">
        <button
          className="w-account-pill"
          onClick={() => clerk.openUserProfile()}
        >
          Manage your sign-in details
        </button>
        <button className="w-account-pill" onClick={() => void signOutTo()}>
          Log out
        </button>
      </div>
    </main>
  );
}
