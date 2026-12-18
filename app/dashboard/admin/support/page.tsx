"use client";
import { useState } from "react";
import Link from "next/link";
import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  PageHeader,
  Panel,
  Empty,
  Status,
  ViewTabs,
} from "@/components/ui-system/primitives";
import {
  CaseState,
  DirectoryFoot,
  caseKinds,
  formatDateTime,
  subjectLabel,
} from "@/components/admin/admin-ui";
import { useCurrentAccount } from "@/components/auth/use-account";

type Filter = "open" | "reviewing" | "resolved" | "dismissed" | "all";
const tabs = [
  { value: "open", label: "Open" },
  { value: "reviewing", label: "In review" },
  { value: "resolved", label: "Resolved" },
  { value: "dismissed", label: "Closed" },
  { value: "all", label: "All cases" },
];
const delivery: Record<
  string,
  { label: string; tone: "neutral" | "critical" }
> = {
  pending: { label: "Sending", tone: "neutral" },
  sent: { label: "Staff notified", tone: "neutral" },
  failed: { label: "Staff email failed", tone: "critical" },
  unconfigured: { label: "Email not set up", tone: "neutral" },
};

export default function AdminSupportPage() {
  const caller = useCurrentAccount();
  const [filter, setFilter] = useState<Filter>("open");
  const { results, status, loadMore } = usePaginatedQuery(
    api.support.queue,
    caller?.role === "admin"
      ? filter === "all"
        ? {}
        : { status: filter }
      : "skip",
    { initialNumItems: 20 },
  );
  return (
    <div className="ds-page">
      <PageHeader
        title="Support & reports"
        description="Private cases from the contact form and reports on listings and messages. Open a case to reply, hold or close it."
      />
      <div className="ds-admin-tabs">
        <ViewTabs
          value={filter}
          onValueChange={(v) => setFilter(v as Filter)}
          tabs={tabs}
        >
          <Panel>
            {status === "LoadingFirstPage" ? (
              <Empty title="Loading cases…" />
            ) : !results.length ? (
              <Empty
                title={filter === "open" ? "No open cases" : "No cases here"}
              >
                {filter === "open"
                  ? "New support requests and reports arrive here."
                  : "No cases have this status."}
              </Empty>
            ) : (
              <div
                className="ds-table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Support cases"
              >
                <table className="ds-table ds-admin-table">
                  <thead>
                    <tr>
                      <th>Case</th>
                      <th>From</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((c) => (
                      <tr key={c._id}>
                        <td className="ds-admin-wrap">
                          <Link href={`/dashboard/support/${c._id}`}>
                            <strong>{subjectLabel(c.subject)}</strong>
                          </Link>
                          {c.category && <small>{c.category}</small>}
                        </td>
                        <td>{c.name}</td>
                        <td>{caseKinds[c.kind]}</td>
                        <td>
                          <CaseState status={c.status} />
                          {c.notificationStatus === "failed" && (
                            <small>
                              <Status tone={delivery.failed.tone}>
                                {delivery.failed.label}
                              </Status>
                            </small>
                          )}
                        </td>
                        <td>{formatDateTime(c.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <DirectoryFoot
              status={status}
              loaded={results.length}
              noun={results.length === 1 ? "case" : "cases"}
              onMore={() => loadMore(20)}
            />
          </Panel>
        </ViewTabs>
      </div>
    </div>
  );
}
