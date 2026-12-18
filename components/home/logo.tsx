import Link from "next/link";
import { Home } from "lucide-react";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

/** Brand mark: navy tile with a house glyph. `inverted` for dark backgrounds. */
export function BrandMark({ inverted = false, className }: { inverted?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg shadow-sm",
        inverted ? "bg-primary-foreground text-primary" : "bg-primary text-primary-foreground",
        className
      )}
    >
      <Home className="h-4 w-4" />
    </span>
  );
}

/** Logo link to the homepage. The brand name always comes from SITE. */
export function Logo({ inverted = false, className, onClick }: { inverted?: boolean; className?: string; onClick?: () => void }) {
  return (
    <Link
      href="/"
      onClick={onClick}
      aria-label={`${SITE.name} home`}
      className={cn(
        "flex min-h-11 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className
      )}
    >
      <BrandMark inverted={inverted} />
      <span className={cn("text-[17px] font-semibold tracking-tight", inverted ? "text-primary-foreground" : "text-primary")}>
        {SITE.name}
      </span>
    </Link>
  );
}
