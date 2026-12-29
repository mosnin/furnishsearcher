"use client";

import { useState } from "react";
import { useConvex, useMutation, usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { DownloadSimple } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  PageHeader,
  Panel,
  Button,
  Empty,
  Status,
  ViewTabs,
} from "@/components/ui-system/primitives";
import { DirectoryFoot } from "@/components/admin/admin-ui";
import { formatDate } from "@/lib/utils";
import { errorMessage } from "@/lib/errors";
import { previewOnly } from "@/lib/preview-services";

type Filter = "waiting" | "invited" | "joined" | "all";
const tabs = [
  { value: "waiting", label: "Waiting" },
  { value: "invited", label: "Invited" },
  { value: "joined", label: "Joined" },
  { value: "all", label: "Everyone" },
];
const roleLabels: Record<string, string> = {
  guest: "Traveler",
  host: "Property owner",
  both: "Traveler and property owner",
};

export default function AdminWaitlistPage() {
  const [filter, setFilter] = useState<Filter>("waiting");
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.waitlist,
    filter === "all" ? {} : { status: filter },
    { initialNumItems: 25 },
  );
  const invite = useMutation(api.admin.inviteFromWaitlist);
  const convex = useConvex();
  const [inviting, setInviting] = useState<Id<"waitlist"> | null>(null),
    [exporting, setExporting] = useState(false);

  async function copyEmail(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      toast.success("Email copied");
    } catch {
      toast.error("Select the email in the table and copy it.");
    }
  }

  async function send(id: Id<"waitlist">, email: string) {
    setInviting(id);
    try {
      await invite({ waitlistId: id });
      toast.success(`Invite sent to ${email}`);
    } catch (e) {
      toast.error(errorMessage(e, "Could not send this invite."));
    } finally {
      setInviting(null);
    }
  }

  async function download() {
    setExporting(true);
    try {
      const result = await convex.query(
        api.admin.exportWaitlist,
        filter === "all" ? {} : { status: filter },
      );
      const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `getaway-waitlist-${filter}-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(
        result.truncated
          ? `Exported the newest ${result.rows.toLocaleString("en-US")} rows. Narrow the filter for the rest.`
          : `Exported ${result.rows.toLocaleString("en-US")} ${result.rows === 1 ? "row" : "rows"}`,
      );
    } catch (e) {
      toast.error(errorMessage(e, "Could not export the waitlist."));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="ds-page">
      <PageHeader
        title="Waitlist"
        description={previewOnly ? undefined : "Invite people individually or export the list."}
        action={
          <Button
            variant="secondary"
            disabled={exporting}
            onClick={() => void download()}
          >
            <DownloadSimple size={15} />
            {exporting ? "Exporting…" : "Export CSV"}
          </Button>
        }
      />
      <ViewTabs
        value={filter}
        onValueChange={(value) => setFilter(value as Filter)}
        tabs={tabs}
      >
        <Panel>
          {status === "LoadingFirstPage" ? (
            <Empty title="Loading the waitlist…" />
          ) : !results.length ? (
            <Empty
              title={
                filter === "waiting" ? "Nobody is waiting" : "No one here yet"
              }
            >
              {filter === "waiting"
                ? "New sign-ups from the waitlist page appear here."
                : "People move here as they are invited and join."}
            </Empty>
          ) : (
            <div
              className="ds-table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Waitlist"
            >
              <table className="ds-table ds-admin-table">
                <thead>
                  <tr>
                    <th>Person</th>
                    <th>Interest</th>
                    <th>Source</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((entry) => (
                    <tr key={entry._id}>
                      <td>
                        <strong>{entry.name || entry.email}</strong>
                        {entry.name && <small>{entry.email}</small>}
                      </td>
                      <td>
                        {entry.role ? roleLabels[entry.role] : "Not given"}
                        {entry.city && <small>{entry.city}</small>}
                      </td>
                      <td>
                        {entry.source
                          ? entry.source.charAt(0).toUpperCase() +
                            entry.source.slice(1)
                          : "Direct"}
                        {entry.referredBy && (
                          <small>Referred by {entry.referredBy}</small>
                        )}
                      </td>
                      <td>{formatDate(entry.createdAt)}</td>
                      <td>
                        <Status
                          tone={
                            entry.status === "joined"
                              ? "positive"
                              : entry.status === "invited"
                                ? "caution"
                                : "neutral"
                          }
                        >
                          {entry.status === "waiting"
                            ? "Waiting"
                            : entry.status === "invited"
                              ? "Invited"
                              : "Joined"}
                        </Status>
                        {entry.invitedAt && (
                          <small>{formatDate(entry.invitedAt)}</small>
                        )}
                      </td>
                      <td>
                        <div className="ds-row-actions">
                          {previewOnly ? (
                            <Button variant="secondary" onClick={() => void copyEmail(entry.email)}
                              aria-label={`Copy email for ${entry.name || entry.email}`}>
                              Copy email
                            </Button>
                          ) : entry.status === "waiting" && (
                            <Button
                              variant="secondary"
                              disabled={inviting !== null}
                              onClick={() => void send(entry._id, entry.email)}
                              aria-label={`Invite ${entry.email}`}
                            >
                              {inviting === entry._id ? "Sending…" : "Invite"}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <DirectoryFoot
            status={status}
            loaded={results.length}
            noun={results.length === 1 ? "person" : "people"}
            onMore={() => loadMore(25)}
          />
        </Panel>
      </ViewTabs>
    </div>
  );
}
