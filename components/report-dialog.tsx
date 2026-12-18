"use client";

import { useId, useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

export type ReportTarget = "listing" | "user" | "message" | "review";
type Reason = "scam" | "inaccurate" | "offensive" | "discrimination" | "safety" | "spam" | "other";

const REASONS: { value: Reason; label: string; hint: string }[] = [
  { value: "scam", label: "Scam or fraud", hint: "Asks for payment off-platform, fake listing" },
  { value: "inaccurate", label: "Inaccurate or misleading", hint: "Photos, price or details don't match" },
  { value: "safety", label: "Safety concern", hint: "Unsafe conditions or behavior" },
  { value: "discrimination", label: "Discrimination", hint: "Unfair treatment of a protected group" },
  { value: "offensive", label: "Offensive content", hint: "Hateful, abusive or explicit" },
  { value: "spam", label: "Spam", hint: "Repeated or irrelevant content" },
  { value: "other", label: "Something else", hint: "Tell us below" },
];

const NOUN: Record<ReportTarget, string> = { listing: "listing", user: "member", message: "message", review: "review" };

interface ReportDialogProps {
  targetType: ReportTarget;
  targetId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Trust & safety report -> api.reports.create. The caller handles sign-in gating. */
export function ReportDialog({ targetType, targetId, open, onOpenChange }: ReportDialogProps) {
  const create = useMutation(api.reports.create);
  const id = useId();
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason) return;
    setBusy(true);
    try {
      const res = await create({ targetType, targetId, reason, details: details.trim() || undefined });
      toast.success(res.duplicate ? "You already reported this. Our team is on it." : "Thanks. Our trust team will review it.");
      onOpenChange(false);
      setReason(null);
      setDetails("");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Report this {NOUN[targetType]}</DialogTitle>
            <DialogDescription>Reports are confidential. The other party is not told who reported them.</DialogDescription>
          </DialogHeader>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-foreground">What&apos;s wrong?</legend>
            <div className="grid gap-2">
              {REASONS.map((r) => (
                <label
                  key={r.value}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors duration-fast has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                    reason === r.value ? "border-primary bg-primary/5" : "border-border hover:bg-secondary"
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-reason`}
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                    className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
                  />
                  <span>
                    <span className="block text-sm font-medium text-foreground">{r.label}</span>
                    <span className="block text-xs text-muted-foreground">{r.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-details`}>Details {reason === "other" ? "" : "(optional)"}</Label>
            <Textarea
              id={`${id}-details`}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={2000}
              rows={4}
              required={reason === "other"}
              className="resize-none"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={busy || !reason || (reason === "other" && !details.trim())} className="press">
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Flag className="mr-2 h-4 w-4" aria-hidden="true" />}
              Submit report
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default ReportDialog;
