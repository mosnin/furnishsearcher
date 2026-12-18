"use client";

import { useEffect } from "react";
import { ArrowClockwise } from "@phosphor-icons/react";
import { errorMessage } from "@/lib/errors";
import {
  ActionLink,
  Button,
  Empty,
  Panel,
} from "@/components/ui-system/primitives";
import "@/components/dashboard/shell.css";

/**
 * Dashboard error boundary. It renders inside the dashboard shell, so the
 * rail and bar stay usable. It shows a person-facing message only: the text
 * of a `userError` from Convex, otherwise a fixed sentence. A render bug's
 * own message ("Cannot read properties of undefined…") is never shown.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="ds-page">
      <Panel role="alert">
        <Empty
          title="This page could not load"
          action={
            <div className="dashboard-error-actions">
              <Button variant="primary" onClick={reset}>
                <ArrowClockwise size={14} /> Try again
              </Button>
              <ActionLink variant="secondary" href="/dashboard">
                Go to your dashboard
              </ActionLink>
            </div>
          }
        >
          {shownMessage(error)}
        </Empty>
      </Panel>
    </div>
  );
}

const FALLBACK =
  "Something went wrong on our side. Try again, or open another page from the menu.";

function shownMessage(error: unknown) {
  const isUserError =
    !!error &&
    typeof error === "object" &&
    (Symbol.for("ConvexError") in error ||
      (error as { name?: unknown }).name === "ConvexError");
  return isUserError ? errorMessage(error, FALLBACK) : FALLBACK;
}
