"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { CalendarDays, ClipboardList, Loader2, PawPrint, Send, Wallet } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Reveal } from "@/components/motion";
import { formatUtc } from "@/components/listing/dates";
import { fmtAgo, money } from "@/components/bookings/format";
import { STATE_OPTIONS } from "@/components/listing-form/schema";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { EmptyState, PageContainer, PageHeader, cardClass } from "./ui";

export interface HousingRequestRow {
  _id: string;
  city: string;
  state: string;
  moveInDate: number;
  duration: number;
  maxBudget: number;
  bedrooms: number;
  petFriendly: boolean;
  description: string;
  createdAt: number;
  requester: { firstName: string };
}

export function RequestCard({ request: r, onRespond }: { request: HousingRequestRow; onRespond: (r: HousingRequestRow) => void }) {
  return (
    <article className={cn(cardClass, "flex h-full flex-col p-4")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-foreground">
            {r.requester.firstName} · {r.city}, {r.state}
          </h3>
          <p className="text-xs text-muted-foreground">Posted {fmtAgo(r.createdAt)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
          {r.bedrooms === 0 ? "Studio" : `${r.bedrooms}+ bd`}
        </span>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-1.5 text-sm text-foreground sm:grid-cols-2">
        <li className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden />
          {formatUtc(r.moveInDate, "MMM d, yyyy")} · {r.duration} mo
        </li>
        <li className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-muted-foreground" aria-hidden />
          Up to {money(r.maxBudget)}/mo
        </li>
        {r.petFriendly && (
          <li className="flex items-center gap-2">
            <PawPrint className="h-4 w-4 text-muted-foreground" aria-hidden />
            Bringing a pet
          </li>
        )}
      </ul>
      {r.description && <p className="mt-3 line-clamp-3 text-sm text-muted-foreground">{r.description}</p>}
      <div className="mt-auto pt-4">
        <Button className="press h-11 w-full gap-2 sm:w-auto" onClick={() => onRespond(r)}>
          <Send className="h-4 w-4" aria-hidden /> Respond with a listing
        </Button>
      </div>
    </article>
  );
}

export function RequestsFilters({
  state,
  city,
  onState,
  onCity,
}: {
  state: string;
  city: string;
  onState: (s: string) => void;
  onCity: (c: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="space-y-1.5 sm:w-56">
        <Label htmlFor="req-state">State</Label>
        <Select value={state || "all"} onValueChange={(v) => onState(v === "all" ? "" : v)}>
          <SelectTrigger id="req-state" className="h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All states</SelectItem>
            {STATE_OPTIONS.map((s) => (
              <SelectItem key={s.code} value={s.code}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5 sm:w-56">
        <Label htmlFor="req-city">City</Label>
        <Input id="req-city" value={city} onChange={(e) => onCity(e.target.value)} placeholder="Exact city name" className="h-11" />
      </div>
    </div>
  );
}

export function RespondDialog({
  request,
  listings,
  onClose,
  onSend,
}: {
  request: HousingRequestRow | null;
  listings: { _id: string; title: string }[] | undefined;
  onClose: () => void;
  onSend: (listingId: string, message: string) => Promise<void>;
}) {
  const [listingId, setListingId] = useState("");
  // null = untouched (show the suggested message); "" is a deliberately cleared box.
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // Reset the draft whenever a different request is opened (it named the previous requester).
  const [forId, setForId] = useState(request?._id);
  if (request && request._id !== forId) {
    setForId(request._id);
    setMessage(null);
    setListingId("");
  }
  const chosen = listingId || listings?.[0]?._id || "";
  const defaultMsg = request
    ? `Hi ${request.requester.firstName}, I saw your request for ${request.city}. My place might be a good fit for your dates. Happy to answer any questions.`
    : "";
  const text = message ?? defaultMsg;

  return (
    <Dialog
      open={request !== null}
      onOpenChange={(o) => {
        if (!o && !sending) {
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Respond to {request?.requester.firstName}</DialogTitle>
          <DialogDescription>Starts a conversation about one of your live listings.</DialogDescription>
        </DialogHeader>
        {listings !== undefined && listings.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            You need a live listing to respond.{" "}
            <Link href="/dashboard/landlord/listings" className="font-medium text-primary underline-offset-4 hover:underline">
              Manage listings
            </Link>
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="respond-listing">Listing</Label>
              <Select value={chosen} onValueChange={setListingId}>
                <SelectTrigger id="respond-listing" className="h-11">
                  <SelectValue placeholder="Choose a listing" />
                </SelectTrigger>
                <SelectContent>
                  {listings?.map((l) => (
                    <SelectItem key={l._id} value={l._id}>
                      {l.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="respond-message">Message</Label>
              <Textarea id="respond-message" rows={5} maxLength={4000} value={text} onChange={(e) => setMessage(e.target.value)} />
            </div>
          </div>
        )}
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" className="press h-11" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button
            className="press h-11 gap-2"
            disabled={sending || !chosen || !text.trim()}
            onClick={async () => {
              setSending(true);
              try {
                await onSend(chosen, text.trim());
              } catch {
                // toasted
              } finally {
                setSending(false);
              }
            }}
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
            Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RequestsList({
  requests,
  status,
  onLoadMore,
  onRespond,
  filtered = false,
}: {
  requests: HousingRequestRow[];
  filtered?: boolean;
  status: "LoadingFirstPage" | "CanLoadMore" | "LoadingMore" | "Exhausted";
  onLoadMore: () => void;
  onRespond: (r: HousingRequestRow) => void;
}) {
  if (status === "LoadingFirstPage") {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-48 rounded-xl" />
        ))}
      </div>
    );
  }
  if (requests.length === 0) {
    return filtered ? (
      <EmptyState icon={ClipboardList} title="No open requests match" description="Try another state or clear the city filter." />
    ) : (
      <EmptyState icon={ClipboardList} title="No open requests right now" description="New requests from travelers show up here." />
    );
  }
  return (
    <>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        {requests.map((r, i) => (
          <li key={r._id}>
            <Reveal index={i} className="h-full">
              <RequestCard request={r} onRespond={onRespond} />
            </Reveal>
          </li>
        ))}
      </ul>
      {(status === "CanLoadMore" || status === "LoadingMore") && (
        <div className="flex justify-center">
          <Button variant="outline" className="press h-11 gap-2" onClick={onLoadMore} disabled={status === "LoadingMore"}>
            {status === "LoadingMore" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Load more
          </Button>
        </div>
      )}
    </>
  );
}

export function HostRequests() {
  const router = useRouter();
  const [state, setState] = useState("");
  const [city, setCity] = useState("");
  const [debouncedCity, setDebouncedCity] = useState("");
  const [active, setActive] = useState<HousingRequestRow | null>(null);

  const timer = useRef<number | undefined>(undefined);
  const onCity = (c: string) => {
    setCity(c);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDebouncedCity(c.trim()), 350);
  };

  const { results, status, loadMore } = usePaginatedQuery(
    api.housingRequests.getOpen,
    { state: state || undefined, city: debouncedCity || undefined },
    { initialNumItems: 12 }
  );
  const mine = useQuery(api.listings.myListings);
  const live = mine?.filter((l) => l.status === "active").map((l) => ({ _id: l._id, title: l.title }));
  const respond = useMutation(api.messages.startFromHousingRequest);

  return (
    <PageContainer className="max-w-6xl">
      <PageHeader title="Housing requests" description="Travelers describe the stay they need. Reach out when your place fits." />
      <RequestsFilters state={state} city={city} onState={setState} onCity={onCity} />
      <RequestsList requests={results as HousingRequestRow[]} status={status} onLoadMore={() => loadMore(12)} onRespond={setActive} filtered={Boolean(state || debouncedCity)} />
      <RespondDialog
        request={active}
        listings={live}
        onClose={() => setActive(null)}
        onSend={async (listingId, content) => {
          if (!active) return;
          try {
            const res = await respond({ requestId: active._id as Id<"housingRequests">, listingId: listingId as Id<"listings">, content });
            toast.success("Message sent");
            setActive(null);
            router.push(`/dashboard/messages?conv=${res.conversationId}`);
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
    </PageContainer>
  );
}
