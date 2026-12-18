"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  PageHeader,
  Panel,
  SelectField,
  Empty,
  Status,
} from "@/components/ui-system/primitives";
import { DirectoryFoot, formatDateTime } from "@/components/admin/admin-ui";

const targetTypes = [
  { value: "all", label: "Everything" },
  { value: "users", label: "Accounts" },
  { value: "listings", label: "Listings" },
  { value: "reviews", label: "Reviews" },
  { value: "waitlist", label: "Waitlist" },
];

/** Plain-language names for audit actions; unknown actions show as stored. */
const actionLabels: Record<string, string> = {
  "user.suspend": "Suspended account",
  "user.unsuspend": "Lifted suspension",
  "user.rename": "Renamed account",
  "role.change": "Changed account type",
  "role.select": "Chose account type",
  "waitlist.invite": "Invited from waitlist",
  "listing.hold": "Held listing",
  "listing.release": "Released listing hold",
  "listing.approve": "Approved listing",
  "listing.reject": "Rejected listing",
  "listing.delete": "Deleted listing",
  "contact.hold": "Held account contact",
  "contact.release": "Released contact hold",
  "review.report_resolved": "Resolved review report",
};

function actionLabel(action: string) {
  if (actionLabels[action]) return actionLabels[action];
  const review = /^review\.(review|response)_(\w+)$/.exec(action);
  if (review)
    return `${review[2].charAt(0).toUpperCase()}${review[2].slice(1)} ${review[1]}`;
  return action;
}

function tone(action: string) {
  if (/suspend$|\.hold$|reject|delete|remove/.test(action))
    return "critical" as const;
  if (/unsuspend|release|approve|publish/.test(action))
    return "positive" as const;
  return "neutral" as const;
}

function targetHref(type: string, id: string) {
  if (type === "listings") return `/listings/${id}`;
  if (type === "users") return `/dashboard/admin/audit?type=users&id=${id}`;
  return null;
}

const valueLabels: Record<string, string> = {
  tenant: "traveler",
  landlord: "property owner",
  admin: "platform admin",
  pending: "not chosen",
};

/** Audit detail is stored as JSON text; show it as label and value pairs. */
function Detail({ detail }: { detail?: string }) {
  if (!detail) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(detail);
  } catch {
    return <small className="ds-admin-quote">{detail}</small>;
  }
  if (!parsed || typeof parsed !== "object")
    return <small className="ds-admin-quote">{String(parsed)}</small>;
  // Raw document ids (caseId, listingId) mean nothing to a reader; the target
  // column already links the subject.
  const entries = Object.entries(parsed as Record<string, unknown>).filter(
    ([key, value]) => value !== undefined && value !== "" && !/Id$/.test(key),
  );
  if (!entries.length) return null;
  return (
    <small className="ds-admin-quote">
      {entries
        .map(
          ([key, value]) =>
            `${key.replace(/([A-Z])/g, " $1").toLowerCase()}: ${typeof value === "object" ? JSON.stringify(value) : (valueLabels[String(value)] ?? String(value))}`,
        )
        .join(" · ")}
    </small>
  );
}

function AuditRoute() {
  const params = useSearchParams();
  return (
    <AuditConsole
      key={params.toString()}
      initialType={params.get("type") ?? "all"}
      targetId={params.get("id") ?? undefined}
    />
  );
}

function AuditConsole({
  initialType,
  targetId,
}: {
  initialType: string;
  targetId?: string;
}) {
  const [type, setType] = useState(
    targetTypes.some((t) => t.value === initialType) ? initialType : "all",
  );
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.auditLog,
    {
      ...(type === "all" ? {} : { targetType: type }),
      ...(targetId && type !== "all" ? { targetId } : {}),
    },
    { initialNumItems: 30 },
  );
  const scoped = !!targetId && type !== "all";

  return (
    <div className="ds-page">
      <PageHeader
        title="Audit log"
        description="Every staff action on accounts, listings, reviews and the waitlist, newest first."
        action={
          scoped ? (
            <Link
              className="ds-button ds-button--secondary"
              href="/dashboard/admin/audit"
            >
              Show everything
            </Link>
          ) : undefined
        }
      />
      <Panel>
        <div className="ds-admin-filters">
          <SelectField
            label="Show"
            value={type}
            onValueChange={setType}
            options={targetTypes}
          />
          {scoped && (
            <p className="ds-caption">
              Showing one {type === "users" ? "account" : "record"}
              {results[0]?.targetName ? `: ${results[0].targetName}` : ""}.
            </p>
          )}
        </div>
        {status === "LoadingFirstPage" ? (
          <Empty title="Loading the audit log…" />
        ) : !results.length ? (
          <Empty title="No recorded actions">
            Staff actions appear here as they happen.
          </Empty>
        ) : (
          <div
            className="ds-table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Audit log"
          >
            <table className="ds-table ds-admin-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {results.map((row) => {
                  const href = targetHref(row.targetType, row.targetId);
                  return (
                    <tr key={row._id}>
                      <td>{formatDateTime(row.createdAt)}</td>
                      <td className="ds-admin-wrap">
                        <Status tone={tone(row.action)}>
                          {actionLabel(row.action)}
                        </Status>
                        <Detail detail={row.detail} />
                      </td>
                      <td>
                        {href ? (
                          <Link className="ds-link" href={href}>
                            {row.targetName ?? row.targetId}
                          </Link>
                        ) : (
                          (row.targetName ?? row.targetId)
                        )}
                        <small>
                          {targetTypes.find((t) => t.value === row.targetType)
                            ?.label ?? row.targetType}
                        </small>
                      </td>
                      <td>
                        {row.actorId
                          ? (row.actorName ?? "Former staff")
                          : "System"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <DirectoryFoot
          status={status}
          loaded={results.length}
          noun={results.length === 1 ? "entry" : "entries"}
          onMore={() => loadMore(30)}
          more="Load older entries"
        />
      </Panel>
    </div>
  );
}

export default function AdminAuditPage() {
  return (
    <Suspense fallback={<Empty title="Loading the audit log…" />}>
      <AuditRoute />
    </Suspense>
  );
}
