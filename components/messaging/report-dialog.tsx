"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

const REASONS = [
  { value: "scam", label: "Scam or fraud", hint: "Asking to pay off-platform, fake listing, phishing" },
  { value: "offensive", label: "Harassment or offensive", hint: "Abusive, threatening or hateful language" },
  { value: "discrimination", label: "Discrimination", hint: "Treating someone differently based on a protected trait" },
  { value: "safety", label: "Safety concern", hint: "Something that puts someone at risk" },
  { value: "spam", label: "Spam", hint: "Unwanted promotion or repeated messages" },
  { value: "other", label: "Something else", hint: "" },
] as const;

type Reason = (typeof REASONS)[number]["value"];

/** Report a user or a single message (api.reports.create). Reports are private to the trust team. */
export function ReportDialog({
  targetType,
  targetId,
  subject,
  open,
  onOpenChange,
}: {
  targetType: "user" | "message";
  targetId: string | null;
  /** e.g. "Alex" or "this message" */
  subject: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const create = useMutation(api.reports.create);
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason || !targetId) return;
    setBusy(true);
    try {
      const res = await create({ targetType, targetId, reason, details: details.trim() || undefined });
      toast.success(res.duplicate ? "You've already reported this. Our team is reviewing it." : "Report sent. Our trust team will review it.");
      setReason(null);
      setDetails("");
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Report {subject}</DialogTitle>
          <DialogDescription>Reports are confidential. {targetType === "user" ? "They won't be told who reported them." : "The sender won't be told."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="sr-only">Reason</legend>
            {REASONS.map((r) => (
              <label
                key={r.value}
                className={cn(
                  "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  reason === r.value ? "border-primary bg-secondary" : "border-border hover:bg-muted/60"
                )}
              >
                <input type="radio" name="report-reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="mt-1 accent-[hsl(var(--primary))]" />
                <span>
                  <span className="block text-sm font-medium text-foreground">{r.label}</span>
                  {r.hint && <span className="block text-xs text-muted-foreground">{r.hint}</span>}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="report-details">Details (optional)</Label>
            <Textarea id="report-details" rows={3} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Anything that helps us understand what happened" />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy} className="min-h-11 sm:min-h-0">
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={!reason || busy} className="press min-h-11 sm:min-h-0">
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
              Send report
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
