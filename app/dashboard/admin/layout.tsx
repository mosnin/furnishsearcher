import type { Metadata } from "next";
import { AdminGate } from "@/components/admin/admin-gate";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: { default: "Admin", template: `%s · Admin | ${SITE.name}` },
  robots: { index: false, follow: false },
};

/** Renders inside the dashboard shell. The gate is client-side; the backend enforces requireAdmin. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <AdminGate>{children}</AdminGate>
    </div>
  );
}
