"use client";
import Link from "next/link";
import { useConvexAuth, usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  PageHeader,
  Panel,
  Empty,
  ActionLink,
} from "@/components/ui-system/primitives";
import {
  CaseState,
  DirectoryFoot,
  caseKinds,
  formatDateTime,
  subjectLabel,
} from "@/components/admin/admin-ui";

export default function SupportCasesPage() {
  const { isAuthenticated } = useConvexAuth();
  const { results, status, loadMore } = usePaginatedQuery(
    api.support.mine,
    isAuthenticated ? {} : "skip",
    { initialNumItems: 20 },
  );
  return (
    <div className="ds-page">
      <PageHeader
        title="Support cases"
        description="Follow up on cases and reports you sent while signed in. Staff notes stay private."
        action={
          <ActionLink variant="primary" href="/contact">
            Contact support
          </ActionLink>
        }
      />
      <Panel>
        {status === "LoadingFirstPage" ? (
          <Empty title="Loading cases…" />
        ) : !results.length ? (
          <Empty
            title="No support cases yet"
            action={<ActionLink href="/contact">Contact support</ActionLink>}
          >
            Questions you send and listings or messages you report appear here.
          </Empty>
        ) : (
          <div
            className="ds-table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Your support cases"
          >
            <table className="ds-table">
              <thead>
                <tr>
                  <th>Case</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {results.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <Link href={`/dashboard/support/${c._id}`}>
                        <strong>{subjectLabel(c.subject)}</strong>
                      </Link>
                    </td>
                    <td>{caseKinds[c.kind]}</td>
                    <td>
                      <CaseState status={c.status} />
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
    </div>
  );
}
