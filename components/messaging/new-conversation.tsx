"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/errors";
import { refreshRealtimeCapability } from "@/lib/realtime";
import { money } from "@/components/bookings/format";
import { ListingThumb, PersonAvatar } from "@/components/bookings/media";
import { Composer } from "./composer";

const STARTERS = [
  "Hi! Is this place available for my dates?",
  "Are utilities and Wi-Fi included in the monthly rate?",
  "Is there parking, and is it included?",
  "I'm a travel nurse on a 13-week contract. Is a mid-month move-in possible?",
];

export interface NewConversationListing {
  _id: string;
  title: string;
  city: string;
  state: string;
  photo: string | null;
  price?: number;
  hostName?: string;
  hostAvatar?: string;
}

/** Presentational compose view for the first message about a listing. */
export function NewConversationView({
  listing,
  draft,
  onDraft,
  onSend,
  sending,
  onBack,
  blockedReason,
}: {
  listing: NewConversationListing;
  draft: string;
  onDraft: (v: string) => void;
  onSend: () => void;
  sending: boolean;
  onBack?: () => void;
  blockedReason?: string | null;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex items-center gap-2 border-b border-border bg-card px-2 py-2 sm:px-4">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className="press flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </button>
        )}
        <PersonAvatar name={listing.hostName} src={listing.hostAvatar} size="md" className={onBack ? "" : "ml-2 md:ml-0"} />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-foreground">New message{listing.hostName ? ` to ${listing.hostName}` : ""}</p>
          <p className="truncate text-xs text-muted-foreground">Host</p>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-xl space-y-6">
          <Link href={`/listings/${listing._id}`} className="lift group flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-sm">
            <ListingThumb src={listing.photo} alt="" sizes="96px" zoom className="h-16 w-24 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{listing.title}</p>
              <p className="text-xs text-muted-foreground">
                {listing.city}, {listing.state}
                {listing.price ? ` · ${money(listing.price)}/mo` : ""}
              </p>
            </div>
          </Link>
          {blockedReason ? (
            <p className="rounded-xl border border-border bg-muted/60 p-4 text-center text-sm text-muted-foreground">{blockedReason}</p>
          ) : (
            <div>
              <p className="mb-2 text-sm font-medium text-foreground">Start with a question</p>
              <div className="flex flex-wrap gap-2">
                {STARTERS.map((s, i) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onDraft(s)}
                    style={{ ["--i" as string]: i }}
                    className="chip-in press min-h-11 rounded-full border border-border bg-card px-3.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 sm:py-1.5"
                  >
                    {s}
                  </button>
                ))}
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                Keep conversations on the platform, and never wire money or pay anyone outside a booking.
              </p>
            </div>
          )}
        </div>
      </div>
      {!blockedReason && <Composer value={draft} onChange={onDraft} onSend={onSend} sending={sending} disabled={sending} autoFocus placeholder="Introduce yourself and share your dates" />}
    </div>
  );
}

/** Connected: ?listing=<id>. Reuses an existing thread if one exists, else api.messages.startConversation. */
export function NewConversation({ listingId, existingConversationId, onBack }: { listingId: string; existingConversationId?: string | null; onBack?: () => void }) {
  const router = useRouter();
  const listing = useQuery(api.listings.getById, { id: listingId as Id<"listings"> });
  const start = useMutation(api.messages.startConversation);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (existingConversationId) router.replace(`/dashboard/messages?conv=${existingConversationId}`, { scroll: false });
  }, [existingConversationId, router]);

  async function onSend() {
    const content = draft.trim();
    if (!content) return;
    setSending(true);
    try {
      const res = await start({ listingId: listingId as Id<"listings">, content });
      void refreshRealtimeCapability();
      router.replace(`/dashboard/messages?conv=${res.conversationId}`, { scroll: false });
    } catch (err) {
      toast.error(errorMessage(err));
      setSending(false);
    }
  }

  if (listing === undefined || existingConversationId) {
    return (
      <div className="flex h-full flex-col gap-4 p-6" aria-busy="true">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="mx-auto h-24 w-full max-w-xl rounded-xl" />
      </div>
    );
  }
  if (listing === null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-[15px] font-semibold text-foreground">This listing isn&apos;t available</p>
        <Link href="/search" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          Find another place
        </Link>
      </div>
    );
  }
  return (
    <NewConversationView
      listing={{
        _id: listing._id,
        title: listing.title,
        city: listing.city,
        state: listing.state,
        photo: listing.photos?.[0] ?? null,
        price: listing.price,
        hostName: listing.host?.name,
        hostAvatar: listing.host?.avatar,
      }}
      draft={draft}
      onDraft={setDraft}
      onSend={onSend}
      sending={sending}
      onBack={onBack}
      blockedReason={listing.viewer.isOwner ? "This is your listing. Guests who message you will appear in your inbox." : null}
    />
  );
}
