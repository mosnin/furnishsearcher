"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { useConvexUploader } from "@/components/photo-upload";
import { PageContainer, PageHeader } from "@/components/dashboard/ui";
import { errorMessage } from "@/lib/errors";
import { ListingForm } from "./listing-form";
import { emptyListingValues, localTodayInput, toPayload } from "./schema";

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-[40px] items-center gap-1 rounded-lg text-sm font-medium text-muted-foreground transition-colors duration-fast hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden /> {children}
    </Link>
  );
}

export function CreateListingPage() {
  const create = useMutation(api.listings.create);
  const uploader = useConvexUploader();
  const router = useRouter();
  const initial = useMemo(() => emptyListingValues(), []);

  return (
    <PageContainer className="max-w-4xl">
      <div className="space-y-2">
        <BackLink href="/dashboard/landlord/listings">Listings</BackLink>
        <PageHeader title="New listing" description="Seven short steps. You can add a video tour once it's submitted." />
      </div>
      <ListingForm
        mode="create"
        initialValues={initial}
        uploader={uploader}
        minDate={localTodayInput()}
        onSubmit={async (values) => {
          try {
            const id = await create(toPayload(values));
            toast.success("Submitted for review", {
              description: "We'll notify you when it's approved.",
              action: { label: "Add a video", onClick: () => router.push(`/dashboard/landlord/listings/${id}/edit#video`) },
            });
            router.push("/dashboard/landlord/listings");
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
    </PageContainer>
  );
}
