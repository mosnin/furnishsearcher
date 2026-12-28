"use client";
import { useState } from "react";
import { useQuery, useAction, useConvexAuth } from "convex/react";
import { api } from "@/convex/_generated/api";
import { ActionLink, Button, Status } from "@/components/ui-system/primitives";
import "@/components/admin/admin.css";
import { toast } from "sonner";
import { errorMessage } from "@/lib/errors";
export function IdentityPanel({ enabled = true }: { enabled?: boolean }) {
  const { isAuthenticated } = useConvexAuth();
  const state = useQuery(
      api.identity.mine,
      enabled && isAuthenticated ? {} : "skip",
    ),
    start = useAction(api.identity.start),
    refresh = useAction(api.identity.refresh);
  const [busy, setBusy] = useState(false);
  async function run(open: boolean, restart = false) {
    setBusy(true);
    try {
      if (open) {
        const url = await start({
          retryExpired: restart || !!state?.sessionExpired,
        });
        if (url) window.location.assign(url);
      } else {
        await refresh({});
        toast.success("Verification status refreshed");
      }
    } catch (error) {
      toast.error(errorMessage(error, "Could not update verification."));
    } finally {
      setBusy(false);
    }
  }
  const status = state
    ? (statusLabels[state.status] ?? state.status.replaceAll("_", " "))
    : "";
  return (
    <section
      id="owner-verification"
      className="ds-panel ds-admin-card scroll-mt-20"
    >
      <header>
        <div>
          <h2>Owner identity verification</h2>
          <p className="ds-caption">
            Verify through Jumio&rsquo;s hosted ID and selfie check, and read
            the provider&rsquo;s consent and privacy terms there. Your ID images
            and document details are never stored by Getaway.
          </p>
        </div>
        {state && (
          <Status
            tone={
              state.status === "passed"
                ? "positive"
                : state.status === "review"
                  ? "caution"
                  : "neutral"
            }
          >
            {status}
            {state.mode === "test" ? " (test)" : ""}
          </Status>
        )}
      </header>
      {!state ? (
        <p className="ds-caption" role="status">
          Loading verification status…
        </p>
      ) : (
        <>
          {!state.configured && state.status !== "passed" && (
            <p className="ds-admin-note">
              Verification is not available yet. Contact support to finish
              provider setup.
            </p>
          )}
          {state.status === "review" && (
            <p className="ds-admin-note">
              This attempt needs review. Contact support with its reference
              before starting another check.
            </p>
          )}
          {state.sessionExpired && (
            <p className="ds-admin-note">
              The resume link has expired. Refresh the status first. Starting
              again creates a new provider check.
            </p>
          )}
          {state.reference && (
            <p className="ds-caption" style={{ overflowWrap: "anywhere" }}>
              Reference {state.reference}
            </p>
          )}
          <div className="ds-admin-actions">
            {state.status !== "passed" && (
              <Button
                disabled={
                  busy ||
                  !state.configured ||
                  ["creating", "review"].includes(state.status)
                }
                onClick={() => void run(true)}
              >
                {busy
                  ? "Working…"
                  : state.sessionExpired
                    ? "Start new verification"
                    : state.status === "pending"
                      ? "Continue verification"
                      : "Start verification"}
              </Button>
            )}
            {state.status === "pending" && !state.sessionExpired && (
              <Button
                variant="secondary"
                disabled={busy || !state.configured}
                onClick={() => void run(true, true)}
              >
                Start a new check
              </Button>
            )}
            {["pending", "review"].includes(state.status) && (
              <Button
                variant="secondary"
                disabled={busy || !state.configured}
                onClick={() => void run(false)}
              >
                Refresh status
              </Button>
            )}
            <ActionLink variant="ghost" href="/dashboard/support">
              Contact support
            </ActionLink>
          </div>
        </>
      )}
    </section>
  );
}

const statusLabels: Record<string, string> = {
  not_started: "Not started",
  creating: "Starting",
  pending: "In progress",
  review: "Needs review",
  passed: "Verified",
  failed: "Not verified",
  expired: "Expired",
};
