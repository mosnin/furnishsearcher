import type { Metadata } from "next";
import { SiteShell } from "@/components/site-shell";
import { ReferralPanel } from "@/components/dashboard/referral-panel";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Invite friends",
  description: `Share your invite link and see who joined ${SITE.name} through you.`,
  robots: { index: false, follow: true },
};

export default function ReferralPage() {
  return (
    <SiteShell className="bg-muted/40">
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Invite friends</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Know a travel nurse, a host or someone relocating? Share your link. When they sign up with it, they show up below.
        </p>
        <div className="mt-8">
          <ReferralPanel />
        </div>
      </div>
    </SiteShell>
  );
}
