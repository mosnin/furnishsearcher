import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: { default: `Dashboard | ${SITE.name}`, template: `%s | ${SITE.name}` },
  robots: { index: false, follow: false },
};

/** Server layout; only the shell (nav, badges, role) is a client component. */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
