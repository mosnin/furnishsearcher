import type { ReactNode } from "react";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import { cn } from "@/lib/utils";

/**
 * Standard public page chrome: sticky navbar, the #main landmark (target of
 * the root skip link) and the footer. Header and footer stay outside <main>.
 */
export function SiteShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Navbar />
      <main id="main" tabIndex={-1} className={cn("flex-1 focus:outline-none", className)}>
        {children}
      </main>
      <Footer />
    </div>
  );
}

export default SiteShell;
