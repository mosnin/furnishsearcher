"use client";

import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useCurrentUser } from "@/hooks/use-current-user";
import { errorMessage } from "@/lib/errors";

/** Current URL (path + query), for sign-in redirects. */
export function useCurrentHref() {
  const pathname = usePathname();
  const params = useSearchParams();
  const qs = params?.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

export function signInHref(redirect: string) {
  return `/sign-in?redirect_url=${encodeURIComponent(redirect)}`;
}

/**
 * Saved-listing hearts for a grid of cards. Optimistic: the heart flips
 * immediately and rolls back with a toast if the mutation fails. Signed-out
 * users are sent to sign-in and come back to the same URL.
 */
export function useSavedListings() {
  const router = useRouter();
  const href = useCurrentHref();
  const { user, isAuthenticated } = useCurrentUser();
  const ids = useQuery(api.saved.mySavedIds, isAuthenticated ? {} : "skip");
  const save = useMutation(api.saved.save);
  const unsave = useMutation(api.saved.unsave);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});

  const savedSet = useMemo(() => {
    const s = new Set<string>((ids ?? []).map(String));
    for (const [id, v] of Object.entries(overrides)) {
      if (v) s.add(id);
      else s.delete(id);
    }
    return s;
  }, [ids, overrides]);

  const toggle = useCallback(
    async (listingId: string) => {
      if (!isAuthenticated) {
        router.push(signInHref(href));
        return;
      }
      if (user === null) {
        toast.message("Finishing your account setup. Try again in a moment.");
        return;
      }
      const next = !savedSet.has(listingId);
      setOverrides((o) => ({ ...o, [listingId]: next }));
      try {
        if (next) await save({ listingId: listingId as Id<"listings"> });
        else await unsave({ listingId: listingId as Id<"listings"> });
        toast.success(next ? "Saved to your list" : "Removed from saved");
      } catch (err) {
        setOverrides((o) => ({ ...o, [listingId]: !next }));
        toast.error(errorMessage(err));
      }
    },
    [isAuthenticated, user, savedSet, save, unsave, router, href]
  );

  return { savedSet, toggle, enabled: true };
}
