import { Suspense } from "react";
import type { Metadata } from "next";
import { SiteShell } from "@/components/site-shell";
import { describeIntent, searchStateFromParams } from "@/components/search/search-params";
import { ResultsGridSkeleton } from "@/components/search/search-ui";
import { Skeleton } from "@/components/ui/skeleton";
import { SITE } from "@/lib/site";
import SearchClient from "./search-client";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { intent } = searchStateFromParams(await searchParams);
  const title = describeIntent(intent);
  return {
    title,
    description: `${title} on ${SITE.name}. ${SITE.tagline}.`,
    // Search result pages are thin, faceted duplicates: keep them out of the index, follow links.
    robots: { index: false, follow: true },
    alternates: { canonical: "/search" },
  };
}

function SearchFallback() {
  return (
    <div className="mx-auto max-w-screen-2xl px-4 sm:px-6 lg:px-8" aria-busy="true" aria-label="Loading search">
      <div className="space-y-3 border-b border-border py-3">
        <Skeleton className="h-[54px] w-full rounded-xl" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-24 rounded-full" />
          <Skeleton className="h-9 w-20 rounded-full" />
          <Skeleton className="h-9 w-28 rounded-full" />
        </div>
      </div>
      <div className="space-y-2 py-4">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-24" />
      </div>
      <ResultsGridSkeleton />
    </div>
  );
}

export default function SearchPage() {
  // Bottom padding below md keeps the floating list/map toggle from covering the footer.
  return (
    <div className="pb-20 md:pb-0">
      <SiteShell>
        <Suspense fallback={<SearchFallback />}>
          <SearchClient />
        </Suspense>
      </SiteShell>
    </div>
  );
}
