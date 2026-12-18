"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/errors";
import { DAY_MS, dateInputToUtc, money, nightsBetween, stayLength, todayUtc, utcToDateInput } from "@/components/bookings/format";

export interface OfferValues {
  checkIn: number;
  checkOut: number;
  monthlyRate: number;
  guests: number;
  pets: boolean;
  message: string;
}

/** Presentational special-offer form (dates, monthly rate, guests, pets, message) with live estimate. */
export function SpecialOfferForm({
  defaultRate,
  guestName,
  onSubmit,
  onCancel,
}: {
  defaultRate?: number;
  guestName?: string;
  onSubmit: (v: OfferValues) => Promise<boolean>;
  onCancel: () => void;
}) {
  const today = todayUtc();
  const [checkIn, setCheckIn] = useState(utcToDateInput(today + 14 * DAY_MS));
  const [checkOut, setCheckOut] = useState(utcToDateInput(today + 104 * DAY_MS));
  const [rate, setRate] = useState(defaultRate ? String(defaultRate) : "");
  const [guests, setGuests] = useState("1");
  const [pets, setPets] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const ci = dateInputToUtc(checkIn);
  const co = dateInputToUtc(checkOut);
  const rateN = Number(rate);
  const guestsN = Number(guests);
  const datesOk = ci !== null && co !== null && ci >= today && co > ci;
  const rateOk = Number.isFinite(rateN) && rateN >= 1 && rateN <= 100_000;
  const guestsOk = Number.isInteger(guestsN) && guestsN >= 1 && guestsN <= 20;
  const valid = datesOk && rateOk && guestsOk && message.trim().length > 0;
  const estimate = datesOk && rateOk ? Math.round(rateN * (nightsBetween(ci!, co!) / 30)) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    await onSubmit({ checkIn: ci!, checkOut: co!, monthlyRate: Math.round(rateN), guests: guestsN, pets, message: message.trim() });
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="offer-in">Check-in</Label>
          <Input id="offer-in" type="date" min={utcToDateInput(today)} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="offer-out">Check-out</Label>
          <Input id="offer-out" type="date" min={checkIn} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} required />
        </div>
      </div>
      {!datesOk && <p className="text-xs text-destructive">Check-out must be after check-in, and check-in can&apos;t be in the past.</p>}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="offer-rate">Monthly rate (USD)</Label>
          <Input id="offer-rate" inputMode="numeric" type="number" min={1} max={100000} step={1} value={rate} onChange={(e) => setRate(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="offer-guests">Guests</Label>
          <Input id="offer-guests" inputMode="numeric" type="number" min={1} max={20} step={1} value={guests} onChange={(e) => setGuests(e.target.value)} required />
        </div>
      </div>
      <div className="flex min-h-11 items-center gap-2">
        <Checkbox id="offer-pets" checked={pets} onCheckedChange={(v) => setPets(v === true)} />
        <Label htmlFor="offer-pets" className="font-normal">
          Pets included
        </Label>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="offer-message">Message to {guestName ?? "the guest"}</Label>
        <Textarea id="offer-message" rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Here's a custom rate for your dates…" required />
      </div>
      <div className="rounded-lg bg-muted/60 p-3 text-sm" aria-live="polite">
        {estimate !== null ? (
          <p className="flex justify-between gap-3">
            <span className="text-muted-foreground">Rent for {stayLength(ci!, co!)}</span>
            <span className="font-semibold tabular-nums text-foreground">{money(estimate)}</span>
          </p>
        ) : (
          <p className="text-muted-foreground">Enter dates and a rate to see the estimate.</p>
        )}
        <p className="mt-1 text-xs text-muted-foreground">Your cleaning fee is added automatically. The guest has 48 hours to accept.</p>
      </div>
      <DialogFooter className="gap-2 sm:gap-0">
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy} className="min-h-11 sm:min-h-0">
          Cancel
        </Button>
        <Button type="submit" disabled={!valid || busy} className="press min-h-11 sm:min-h-0">
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
          Send offer
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Connected: api.bookings.sendOffer for the conversation's guest. */
export function SpecialOfferDialog({
  conversationId,
  listingId,
  defaultRate,
  guestName,
  open,
  onOpenChange,
}: {
  conversationId: string;
  listingId: string;
  defaultRate?: number;
  guestName?: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const sendOffer = useMutation(api.bookings.sendOffer);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Send a special offer</DialogTitle>
          <DialogDescription>Offer {guestName ?? "this guest"} custom dates and a monthly rate. If they accept, the booking is confirmed.</DialogDescription>
        </DialogHeader>
        <SpecialOfferForm
          defaultRate={defaultRate}
          guestName={guestName}
          onCancel={() => onOpenChange(false)}
          onSubmit={async (v) => {
            try {
              await sendOffer({ conversationId: conversationId as Id<"conversations">, listingId: listingId as Id<"listings">, ...v });
              toast.success("Offer sent. It appears in the conversation.");
              onOpenChange(false);
              return true;
            } catch (err) {
              toast.error(errorMessage(err));
              return false;
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
