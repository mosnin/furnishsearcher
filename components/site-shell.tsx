import type { ReactNode } from "react";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import { cn } from "@/lib/utils";

/** Standard public page chrome: navbar, main landmark, footer. */
export function SiteShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <>
      <Navbar />
      <main id="main" className={cn("min-h-[60vh]", className)}>
        {children}
      </main>
      <Footer />
    </>
  );
}
