"use client";

import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AdminPageHeader } from "../page-header";
import { AuditTable } from "../audit-table";

export function AuditConsole() {
  const { results, status, loadMore } = usePaginatedQuery(api.admin.listAuditLog, {}, { initialNumItems: 50 });
  return (
    <div className="space-y-5">
      <AdminPageHeader title="Audit log" description="Every privileged action, newest first. Entries cannot be edited." />
      <AuditTable rows={status === "LoadingFirstPage" ? undefined : results} status={status} onLoadMore={() => loadMore(50)} />
    </div>
  );
}
