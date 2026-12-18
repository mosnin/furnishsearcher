"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Loader2, Pencil, Plus, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/errors";

export interface QuickReply {
  _id: string;
  title: string;
  body: string;
}

const MAX_REPLIES = 30;

type Draft = { id: string | null; title: string; body: string };

/** Presentational picker + inline manager for saved replies. */
export function QuickRepliesPanel({
  replies,
  onInsert,
  onSave,
  onRemove,
}: {
  /** undefined = loading */
  replies: QuickReply[] | undefined;
  onInsert: (body: string) => void;
  onSave: (draft: { id: string | null; title: string; body: string }) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setBusy("save");
    const ok = await onSave(draft);
    setBusy(null);
    if (ok) setDraft(null);
  }

  if (draft) {
    return (
      <form onSubmit={save} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="qr-title">Name</Label>
          <Input id="qr-title" value={draft.title} maxLength={80} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Check-in details" autoFocus />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="qr-body">Reply</Label>
          <Textarea id="qr-body" value={draft.body} maxLength={2000} rows={5} onChange={(e) => setDraft({ ...draft, body: e.target.value })} placeholder="Thanks for reaching out! The place is available…" />
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => setDraft(null)} className="min-h-11 sm:min-h-0">
            Cancel
          </Button>
          <Button type="submit" disabled={!draft.title.trim() || !draft.body.trim() || busy !== null} className="press min-h-11 sm:min-h-0">
            {busy === "save" && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            Save reply
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-3">
      {replies === undefined ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-lg" />
        </div>
      ) : replies.length === 0 ? (
        <p className="rounded-lg bg-muted/60 p-4 text-center text-sm text-muted-foreground">Save answers you send often, like check-in steps or parking info.</p>
      ) : (
        <ul className="max-h-[50dvh] space-y-2 overflow-y-auto pr-1">
          {replies.map((r, i) => (
            <li key={r._id} className="chip-in group flex items-stretch gap-1 rounded-lg border border-border bg-card" style={{ ["--i" as string]: i }}>
              <button
                type="button"
                onClick={() => onInsert(r.body)}
                className="min-w-0 flex-1 rounded-l-lg p-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span className="block truncate text-sm font-medium text-foreground">{r.title}</span>
                <span className="line-clamp-2 text-xs text-muted-foreground">{r.body}</span>
              </button>
              <div className="flex items-center pr-1">
                <button
                  type="button"
                  aria-label={`Edit ${r.title}`}
                  onClick={() => setDraft({ id: r._id, title: r.title, body: r.body })}
                  className="press flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9 sm:w-9"
                >
                  <Pencil className="h-4 w-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${r.title}`}
                  disabled={busy === r._id}
                  onClick={async () => {
                    setBusy(r._id);
                    await onRemove(r._id);
                    setBusy(null);
                  }}
                  className="press flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9 sm:w-9"
                >
                  {busy === r._id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="outline"
        className="press min-h-11 w-full sm:min-h-0"
        disabled={(replies?.length ?? 0) >= MAX_REPLIES}
        onClick={() => setDraft({ id: null, title: "", body: "" })}
      >
        <Plus className="mr-2 h-4 w-4" aria-hidden />
        {(replies?.length ?? 0) >= MAX_REPLIES ? `Limit of ${MAX_REPLIES} reached` : "New quick reply"}
      </Button>
    </div>
  );
}

/** Composer tool button that opens the connected quick replies manager. */
export function QuickRepliesButton({ onInsert }: { onInsert: (body: string) => void }) {
  const [open, setOpen] = useState(false);
  const replies = useQuery(api.quickReplies.list, open ? {} : "skip");
  const create = useMutation(api.quickReplies.create);
  const update = useMutation(api.quickReplies.update);
  const remove = useMutation(api.quickReplies.remove);

  return (
    <>
      <button
        type="button"
        aria-label="Quick replies"
        title="Quick replies"
        onClick={() => setOpen(true)}
        className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Zap className="h-5 w-5" aria-hidden />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Quick replies</DialogTitle>
            <DialogDescription>Pick one to drop it into your message. You can edit before sending.</DialogDescription>
          </DialogHeader>
          <QuickRepliesPanel
            replies={replies}
            onInsert={(body) => {
              onInsert(body);
              setOpen(false);
            }}
            onSave={async ({ id, title, body }) => {
              try {
                if (id) await update({ id: id as Id<"quickReplies">, title, body });
                else await create({ title, body });
                toast.success(id ? "Quick reply updated" : "Quick reply saved");
                return true;
              } catch (err) {
                toast.error(errorMessage(err));
                return false;
              }
            }}
            onRemove={async (id) => {
              try {
                await remove({ id: id as Id<"quickReplies"> });
                toast.success("Quick reply deleted");
                return true;
              } catch (err) {
                toast.error(errorMessage(err));
                return false;
              }
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
