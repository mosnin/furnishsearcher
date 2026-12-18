"use client";

import { useEffect } from "react";
import { ArrowClockwise } from "@phosphor-icons/react";
import {
  ActionLink,
  Button,
  Empty,
  Panel,
} from "@/components/ui-system/primitives";
import { dashboardErrorText } from "@/components/dashboard/error-text";
import "@/components/dashboard/shell.css";

/**
 * Dashboard error boundary. It renders inside the dashboard shell, so the
 * rail and bar stay usable. It shows a person-facing message only: the text
 * of a `userError` from Convex, otherwise a fixed sentence. A render bug's
 * own message ("Cannot read properties of undefined…") is never shown.
 *
 * "Try again" calls `retry()`, which re-fetches and re-renders the segment
 * (Next 16.3+). `reset()` only clears the boundary and is the fallback.
 */
export default function DashboardError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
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
              <Button variant="primary" onClick={() => (retry ?? reset)()}>
                <ArrowClockwise size={14} /> Try again
              </Button>
              <ActionLink variant="secondary" href="/dashboard">
                Go to your dashboard
              </ActionLink>
            </div>
          }
        >
          {dashboardErrorText(error)}
        </Empty>
      </Panel>
    </div>
  );
}
