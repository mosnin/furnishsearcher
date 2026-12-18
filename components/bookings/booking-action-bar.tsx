"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { BookingAction } from "./types";

export type ActionPayload = { reason?: string; note?: string };
export type RunAction = (action: Exclude<BookingAction, "review">, payload?: ActionPayload) => Promise<boolean>;

const LABEL: Record<BookingAction, string> = {
  accept: "Accept",
  decline: "Decline",
  confirm: "Confirm booking",
  withdraw: "Withdraw request",
  cancel: "Cancel booking",
  review: "Leave a review",
};

type DialogSpec = {
  title: string;
  description: string;
  field?: { label: string; placeholder: string; required: boolean; key: "reason" | "note"; max: number };
  confirm: string;
  destructive?: boolean;
};

function dialogFor(action: Exclude<BookingAction, "review">, role: "guest" | "host" | "admin"): DialogSpec {
  switch (action) {
    case "accept":
      return {
        title: "Accept this request?",
        description: "The guest gets 48 hours to confirm. Dates are reserved once they confirm.",
        field: { label: "Note to guest (optional)", placeholder: "Looking forward to hosting you…", required: false, key: "note", max: 1000 },
        confirm: "Accept request",
      };
    case "decline":
      return {
        title: "Decline this request?",
        description: "The guest is notified. A short reason helps them plan.",
        field: { label: "Reason (optional)", placeholder: "Those dates overlap another stay…", required: false, key: "reason", max: 1000 },
        confirm: "Decline request",
        destructive: true,
      };
    case "confirm":
      return {
        title: "Confirm this booking?",
        description: "This reserves the dates. The address and check-in details unlock once confirmed.",
        confirm: "Confirm booking",
      };
    case "withdraw":
      return {
        title: "Withdraw your request?",
        description: "The host is notified and the request closes. You can request again later.",
        confirm: "Withdraw request",
        destructive: true,
      };
    case "cancel":
      return {
        title: "Cancel this booking?",
        description:
          role === "guest"
            ? "Check the cancellation policy before you cancel. The host is notified with your reason."
            : "Your guest is notified with your reason, and the dates reopen on your calendar.",
        field: { label: "Reason (required)", placeholder: "Tell the other party why…", required: true, key: "reason", max: 1000 },
        confirm: "Cancel booking",
        destructive: true,
      };
  }
}

const ORDER: BookingAction[] = ["accept", "confirm", "review", "decline", "withdraw", "cancel"];
const PRIMARY: BookingAction[] = ["accept", "confirm", "review"];

/**
 * Renders the server-provided `actions` list as buttons; destructive and note-taking
 * actions open a confirmation dialog. All mutation wiring lives in `run`.
 */
export function BookingActionBar({
  actions,
  role,
  run,
  onReview,
  only,
  className,
  compact = false,
}: {
  actions: BookingAction[];
  role: "guest" | "host" | "admin";
  run: RunAction;
  onReview?: () => void;
  /** Restrict to a subset (e.g. ["accept","decline"] on request cards). */
  only?: BookingAction[];
  className?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState<Exclude<BookingAction, "review"> | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const list = ORDER.filter((a) => actions.includes(a) && (!only || only.includes(a)) && (a !== "review" || onReview));
  if (!list.length) return null;

  const spec = open ? dialogFor(open, role) : null;
  const canSubmit = !busy && (!spec?.field?.required || text.trim().length > 0);

  async function submit() {
    if (!open || !spec) return;
    setBusy(true);
    const value = text.trim();
    const ok = await run(open, spec.field && value ? { [spec.field.key]: value } : undefined);
    setBusy(false);
    if (ok) {
      setOpen(null);
      setText("");
    }
  }

  return (
    <>
      <div className={cn("flex flex-wrap gap-2", className)}>
        {list.map((a) => (
          <Button
            key={a}
            type="button"
            size={compact ? "sm" : "default"}
            variant={PRIMARY.includes(a) ? "default" : "outline"}
            className={cn("press min-h-11 sm:min-h-0", !PRIMARY.includes(a) && a !== "decline" && "text-destructive hover:bg-destructive/5 hover:text-destructive")}
            onClick={() => {
              if (a === "review") return onReview?.();
              setText("");
              setOpen(a);
            }}
          >
            {LABEL[a]}
          </Button>
        ))}
      </div>

      <Dialog open={open !== null} onOpenChange={(o) => !busy && !o && setOpen(null)}>
        <DialogContent className="sm:max-w-md">
          {spec && (
            <>
              <DialogHeader>
                <DialogTitle>{spec.title}</DialogTitle>
                <DialogDescription>{spec.description}</DialogDescription>
              </DialogHeader>
              {spec.field && (
                <div className="space-y-2">
                  <Label htmlFor="booking-action-text">{spec.field.label}</Label>
                  <Textarea
                    id="booking-action-text"
                    value={text}
                    maxLength={spec.field.max}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={spec.field.placeholder}
                    rows={3}
                    autoFocus
                  />
                </div>
              )}
              <DialogFooter className="gap-2 sm:gap-0">
                <Button type="button" variant="outline" className="min-h-11 sm:min-h-0" onClick={() => setOpen(null)} disabled={busy}>
                  Back
                </Button>
                <Button
                  type="button"
                  variant={spec.destructive ? "destructive" : "default"}
                  className="press min-h-11 sm:min-h-0"
                  onClick={submit}
                  disabled={!canSubmit}
                >
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                  {spec.confirm}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
