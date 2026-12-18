"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AdminNav } from "./admin-nav";
import { formatCount } from "./format";

/** Admin nav with live "needs attention" counts (pending listings, open reports, new inbound). */
export function AdminLiveNav() {
  const o = useQuery(api.admin.overview);
  const badge = (c?: { count: number; capped: boolean }) => (c && c.count > 0 ? formatCount(c) : undefined);
  return (
    <AdminNav
      badges={{
        "/dashboard/admin/listings": badge(o?.listingsByStatus.pending),
        "/dashboard/admin/reports": badge(o?.openReports),
        "/dashboard/admin/inbound": badge(o?.newInbound),
      }}
    />
  );
}
