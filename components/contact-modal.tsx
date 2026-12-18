"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation } from "convex/react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/errors";
import { SITE } from "@/lib/site";

interface ContactModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listingId: string;
  listingTitle: string;
  hostName?: string;
  /** For the gallery: render the success state directly. */
  initialConversationId?: string;
}

const MAX = 4000;

/** Starts (or continues) a conversation with the host via api.messages.startConversation. */
export function ContactModal({ open, onOpenChange, listingId, listingTitle, hostName, initialConversationId }: ContactModalProps) {
  const start = useMutation(api.messages.startConversation);
  const id = useId();
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(initialConversationId ?? null);
  const host = hostName ?? "the host";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const text = content.trim();
    if (!text) return;
    setBusy(true);
    try {
      const res = await start({ listingId: listingId as Id<"listings">, content: text });
      setConversationId(res.conversationId);
      setContent("");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o && !initialConversationId) setConversationId(null);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        {conversationId ? (
          <div className="flex flex-col items-center py-4 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success/10 text-success">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <DialogTitle className="mt-4">Message sent</DialogTitle>
            <DialogDescription className="mt-1">
              {host} will reply in your inbox. You will also get an email when they do.
            </DialogDescription>
            <div className="mt-6 flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-center">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Keep browsing
              </Button>
              <Button asChild className="press">
                <Link href={`/dashboard/messages?conv=${conversationId}`}>Go to conversation</Link>
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Message {host}</DialogTitle>
              <DialogDescription className="line-clamp-1">About {listingTitle}</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-msg`}>Your message</Label>
              <Textarea
                id={`${id}-msg`}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                maxLength={MAX}
                rows={6}
                required
                autoFocus
                placeholder="Hi! I'm interested in your place. A little about me and my stay: dates, who's coming, reason for the trip…"
                className="resize-none"
                aria-describedby={`${id}-hint`}
              />
              <p id={`${id}-hint`} className="flex justify-between text-xs text-muted-foreground">
                <span>Keep payments and contact details on {SITE.name} until you book.</span>
                <span className="tabular-nums">
                  {content.length}/{MAX}
                </span>
              </p>
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !content.trim()} className="press">
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Send message
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default ContactModal;
