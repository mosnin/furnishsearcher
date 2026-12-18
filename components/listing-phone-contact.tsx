"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Phone } from "@phosphor-icons/react";
import { Button } from "@/components/ui-system/primitives";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAuthState } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";

export function useContactClock(expiresAt: number | null | undefined) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!expiresAt) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function refresh() {
      const current = Date.now();
      setNow(current);
      const remaining = expiresAt! - current;
      if (remaining > 0)
        timer = setTimeout(refresh, Math.min(remaining + 10, 2147483647));
    }
    refresh();
    return () => {
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [expiresAt]);
  return Math.max(now, Date.now());
}
export function OwnerPhoneSettings({
  phoneMatches,
}: {
  phoneMatches: boolean;
}) {
  const state = useQuery(api.phoneContacts.settings, {});
  const save = useMutation(api.phoneContacts.setEnabled);
  const [busy, setBusy] = useState(false);
  const now = useContactClock(state?.expiresAt);
  const enabled =
    !!state?.enabled && !!state.expiresAt && state.expiresAt > now;
  return (
    <div className="ds-panel mt-4 p-4">
      <h3 className="font-semibold">Calls from your listings</h3>
      <p className="ds-caption mt-2">
        Choose whether signed-in travelers can reveal your saved, confirmed
        phone number on all your published rental spaces. This does not send a
        call or text. People may keep a number they have already seen.
      </p>
      <p className="ds-caption mt-2">
        Sharing stops when you turn it off, change the number or its
        confirmation expires. Refreshing confirmation does not extend this
        permission; enable it again for the new confirmation period.
      </p>
      <Button
        type="button"
        variant="secondary"
        className="mt-3"
        disabled={
          busy || !state || (!enabled && (!state.canEnable || !phoneMatches))
        }
        onClick={async () => {
          setBusy(true);
          try {
            await save({ enabled: !enabled });
            toast.success(
              enabled
                ? "Listing phone contact disabled"
                : "Listing phone contact enabled",
            );
          } catch (error) {
            toast.error(
              errorMessage(error, "Could not save phone-contact settings."),
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy
          ? "Saving…"
          : enabled
            ? "Disable listing phone contact"
            : "Enable listing phone contact"}
      </Button>
      {!state?.canEnable && (
        <p className="ds-caption mt-2">
          Confirm your saved phone number to enable calls.
        </p>
      )}
      {!phoneMatches && (
        <p className="ds-caption mt-2">
          Save and confirm the edited number before enabling contact.
        </p>
      )}
    </div>
  );
}
export function ListingPhoneContact({
  listingId,
}: {
  listingId: Id<"listings">;
}) {
  const { authUserId: userId, isLoaded } = useAuthState();
  return (
    <PhoneReveal
      key={`${listingId}:${userId ?? "anonymous"}`}
      listingId={listingId}
      ready={isLoaded}
    />
  );
}
function PhoneReveal({
  listingId,
  ready,
}: {
  listingId: Id<"listings">;
  ready: boolean;
}) {
  const { isLoading } = useConvexAuth();
  const availability = useQuery(
    api.phoneContacts.availability,
    ready && !isLoading ? { listingId } : "skip",
  );
  const reveal = useMutation(api.phoneContacts.reveal);
  const [result, setResult] = useState<{
    phone: string;
    revision: number;
    expiresAt: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const now = useContactClock(availability?.expiresAt);
  if (
    !ready ||
    isLoading ||
    !availability ||
    availability.status === "unavailable"
  )
    return null;
  if (availability.status === "sign-in")
    return (
      <Link
        className="w-property-contact-button"
        href={`/sign-in?redirect_url=${encodeURIComponent(`/listings/${listingId}`)}`}
      >
        Sign in for phone contact
      </Link>
    );
  if (!availability.expiresAt || availability.expiresAt <= now) return null;
  const current =
    result &&
    result.revision === availability.revision &&
    result.expiresAt === availability.expiresAt &&
    result.expiresAt > now;
  return (
    <div className="w-property-phone">
      {current ? (
        <a className="w-property-phone-number" href={`tel:${result.phone}`}>
          <Phone size={16} aria-hidden />
          {result.phone}
        </a>
      ) : (
        <button
          type="button"
          disabled={busy}
          className="w-property-phone-reveal"
          onClick={async () => {
            setBusy(true);
            try {
              setResult(await reveal({ listingId }));
            } catch (error) {
              setResult(null);
              toast.error(
                errorMessage(
                  error,
                  "Phone contact is unavailable. Try listing messages.",
                ),
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <Phone size={16} aria-hidden />
          {busy ? "Checking…" : "Show owner phone number"}
        </button>
      )}
      <p>
        Keep stay terms and confirmations in your message thread. Revealing a
        number does not place a call.
      </p>
    </div>
  );
}
