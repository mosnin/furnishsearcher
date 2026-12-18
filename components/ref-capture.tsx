"use client";

import { useEffect } from "react";

/**
 * Stores a `?ref=` code from the current URL so UserSync (app/providers.tsx)
 * sends it with the first users.store call. Same format rules as /referral/join.
 */
export function RefCapture() {
  useEffect(() => {
    const ref = (new URLSearchParams(window.location.search).get("ref") ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9]{4,16}$/.test(ref)) return;
    try {
      window.localStorage.setItem("ref_code", ref);
    } catch {
      // storage blocked: sign-up still works, just without attribution
    }
  }, []);
  return null;
}
