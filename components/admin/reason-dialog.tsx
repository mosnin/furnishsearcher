"use client";

import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * Confirmation dialog with an optional/required free-text reason and preset chips.
 * onConfirm should throw on failure (the caller toasts); the dialog stays open then.
 */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  reason = "required",
  reasonLabel = "Reason",
  placeholder,
  presets,
  maxLength = 1000,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  reason?: "required" | "optional" | "none";
  reasonLabel?: string;
  placeholder?: string;
  presets?: string[];
  maxLength?: number;
  onConfirm: (reason: string) => Promise<void> | void;
  /** Extra controls rendered above the reason field (e.g. an action picker). */
  children?: React.ReactNode;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const fieldId = useId();
  // Reset the field each time the dialog opens (state adjustment during render).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setText("");
  }
  const trimmed = text.trim();
  const invalid = reason === "required" && trimmed.length === 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalid || busy) return;
    setBusy(true);
    try {
      await onConfirm(trimmed);
      onOpenChange(false);
    } catch {
      // caller surfaced the error
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          {children}
          {reason !== "none" ? (
            <div className="grid gap-2">
              <Label htmlFor={fieldId}>
                {reasonLabel}
                {reason === "optional" ? <span className="font-normal text-muted-foreground"> (optional)</span> : null}
              </Label>
              {presets?.length ? (
                <div className="flex flex-wrap gap-2" aria-label="Common reasons">
                  {presets.map((p, i) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setText(p)}
                      style={{ "--i": i } as React.CSSProperties}
                      className={cn(
                        "chip-in press min-h-8 rounded-full border px-3 text-xs font-medium transition-colors duration-fast max-sm:min-h-11",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        text === p
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      )}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              ) : null}
              <Textarea
                id={fieldId}
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, maxLength))}
                placeholder={placeholder}
                rows={4}
                required={reason === "required"}
                aria-describedby={`${fieldId}-count`}
              />
              <p id={`${fieldId}-count`} className="text-right text-xs tabular-nums text-muted-foreground">
                {text.length}/{maxLength}
              </p>
            </div>
          ) : null}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" className="press max-sm:h-11" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={destructive ? "destructive" : "default"}
              className="press max-sm:h-11"
              disabled={invalid || busy}
            >
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
