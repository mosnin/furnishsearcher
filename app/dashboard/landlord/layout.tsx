import type { ReactNode } from "react";
import { HostOnly } from "@/components/dashboard/host-only";

export default function HostLayout({ children }: { children: ReactNode }) {
  return <HostOnly>{children}</HostOnly>;
}
