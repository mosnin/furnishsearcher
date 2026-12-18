import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { SiteShell } from "@/components/site-shell";
import { HostProfile } from "@/components/home/host-profile";

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Convex document ids are lowercase base32; anything else can never resolve. */
const looksLikeId = (id: string) => /^[a-z0-9]{16,64}$/.test(id);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  let name: string | null = null;
  // Only reach Convex when a deployment is configured (dev/CI builds run without one).
  if (process.env.NEXT_PUBLIC_CONVEX_URL && looksLikeId(id)) {
    try {
      const host = await fetchQuery(api.users.getPublicProfile, { userId: id as Id<"users"> });
      name = host?.name ?? null;
    } catch {
      name = null;
    }
  }
  return {
    title: name ? `${name}, host` : "Host profile",
    description: "Homes, reviews and response stats for this host.",
    alternates: { canonical: `/landlords/${id}` },
  };
}

export default async function LandlordProfilePage({ params }: PageProps) {
  const { id } = await params;
  if (!looksLikeId(id)) notFound();
  return (
    <SiteShell>
      <HostProfile id={id} />
    </SiteShell>
  );
}
