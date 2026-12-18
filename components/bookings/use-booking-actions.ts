"use client";

import { useCallback } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/errors";
import type { RunAction } from "./booking-action-bar";

const SUCCESS = {
  accept: "Request accepted. The guest has 48 hours to confirm.",
  decline: "Request declined.",
  confirm: "Booking confirmed. Your dates are reserved.",
  withdraw: "Request withdrawn.",
  cancel: "Booking cancelled.",
} as const;

/** Wires BookingActionBar to Convex. Results update reactively through the queries. */
export function useBookingActions(bookingId: string): RunAction {
  const accept = useMutation(api.bookings.accept);
  const decline = useMutation(api.bookings.decline);
  const confirm = useMutation(api.bookings.confirm);
  const withdraw = useMutation(api.bookings.withdraw);
  const cancel = useMutation(api.bookings.cancel);

  return useCallback<RunAction>(
    async (action, payload) => {
      const id = bookingId as Id<"bookings">;
      try {
        if (action === "accept") await accept({ bookingId: id, note: payload?.note });
        else if (action === "decline") await decline({ bookingId: id, reason: payload?.reason });
        else if (action === "confirm") await confirm({ bookingId: id });
        else if (action === "withdraw") await withdraw({ bookingId: id });
        else if (action === "cancel") await cancel({ bookingId: id, reason: payload?.reason ?? "" });
        toast.success(SUCCESS[action]);
        return true;
      } catch (err) {
        toast.error(errorMessage(err));
        return false;
      }
    },
    [bookingId, accept, decline, confirm, withdraw, cancel]
  );
}
