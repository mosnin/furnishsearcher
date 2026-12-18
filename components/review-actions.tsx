"use client";
import { useRef, useState } from "react";
import { useConvexAuth, useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button, Modal } from "@/components/ui-system/primitives";
import { Textarea } from "@/components/admin/admin-ui";
import { toast } from "sonner";
import { errorMessage } from "@/lib/errors";
const responseLabels: Record<string, string> = {
  pending: "in moderation",
  approved: "published",
  rejected: "declined",
  removed: "removed",
};
export function ReviewActions({ id }: { id: Id<"reviews"> }) {
  const { isAuthenticated } = useConvexAuth(),
    state = useQuery(api.reviews.actions, isAuthenticated ? { id } : "skip"),
    respond = useMutation(api.reviews.respond),
    flag = useMutation(api.reviews.flag);
  const [mode, setMode] = useState<"reply" | "report" | null>(null),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false);
  const focus = useRef<HTMLElement | null>(null);
  if (!state) return null;
  async function submit() {
    setBusy(true);
    try {
      if (mode === "reply") await respond({ id, body: text });
      else await flag({ id, reason: text });
      toast.success(
        mode === "reply"
          ? "Reply sent for moderation"
          : "Sent to staff for review",
      );
      setMode(null);
      setText("");
    } catch (e) {
      toast.error(errorMessage(e, "Could not send this. Try again."));
    } finally {
      setBusy(false);
    }
  }
  const min = mode === "reply" ? 3 : 10;
  return (
    <>
      {state.responseStatus && (
        <p className="ds-caption">
          Your response:{" "}
          {responseLabels[state.responseStatus] ?? state.responseStatus}
          {state.responseNote ? `. ${state.responseNote}` : ""}
        </p>
      )}
      {state.canRespond && (
        <Button
          variant="secondary"
          onClick={(e) => {
            focus.current = e.currentTarget;
            setMode("reply");
            setText(state.responseDraft);
          }}
        >
          Reply to review
        </Button>
      )}
      <Button
        variant="ghost"
        disabled={state.reported}
        onClick={(e) => {
          focus.current = e.currentTarget;
          setMode("report");
          setText("");
        }}
      >
        {state.reported
          ? "Staff review requested"
          : state.isAuthor
            ? "Request removal"
            : "Report review"}
      </Button>
      <Modal
        open={mode !== null}
        onOpenChange={(next) => {
          if (!next && !busy) setMode(null);
        }}
        title={
          mode === "reply"
            ? "Reply to review"
            : state.isAuthor
              ? "Request removal"
              : "Report review"
        }
        description={
          mode === "reply"
            ? "Your reply is public once staff approve it."
            : "Only staff see your reason."
        }
        finalFocus={focus}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="ds-dialog-body">
            <label className="ds-field">
              {mode === "reply" ? "Public reply" : "Reason"}
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={1000}
                minLength={min}
                required
                disabled={busy}
              />
            </label>
          </div>
          <footer className="ds-dialog-footer">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setMode(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy || text.trim().length < min}>
              {busy
                ? "Sending…"
                : mode === "reply"
                  ? "Send reply"
                  : "Send to staff"}
            </Button>
          </footer>
        </form>
      </Modal>
    </>
  );
}
