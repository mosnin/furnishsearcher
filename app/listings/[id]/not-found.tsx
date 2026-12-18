import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteShell } from "@/components/site-shell";

export default function ListingNotFound() {
  return (
    <SiteShell>
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <SearchX className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-foreground">Listing not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">The link may be wrong, or the home is no longer listed.</p>
        <Button asChild className="press mt-6">
          <Link href="/search">Browse homes</Link>
        </Button>
      </div>
    </SiteShell>
  );
}
