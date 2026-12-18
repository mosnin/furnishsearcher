"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Check, Copy, LogIn, Users } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtAgo } from "@/components/bookings/format";
import { SITE } from "@/lib/site";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { EmptyState, SectionCard, StatCard, cardClass } from "./ui";

export interface ReferralStats {
  code: string | null;
  totalReferrals: number;
  converted: number;
  referrals: { _id: string; status: string; createdAt: number; firstName: string }[];
}

export const inviteLink = (code: string) => `${SITE.url}/referral/join?ref=${encodeURIComponent(code)}`;

export function ReferralView({ stats, code }: { stats: ReferralStats | undefined; code: string | null | undefined }) {
  const [copied, setCopied] = useState(false);
  const link = code ? inviteLink(code) : "";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Invite link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the link and copy it manually.");
    }
  };
  return (
    <div className="space-y-6">
      <SectionCard title="Your invite link">
        {code === undefined ? (
          <Skeleton className="h-11" />
        ) : code === null ? (
          <p className="text-sm text-muted-foreground">We couldn&apos;t create your link. Refresh to try again.</p>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor="invite-link" className="sr-only">
              Invite link
            </label>
            <Input id="invite-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="h-11 font-mono text-sm" />
            <Button onClick={() => void copy()} className="press h-11 shrink-0 gap-2" aria-label="Copy invite link">
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Referral rewards aren&apos;t available yet. We track sign-ups from your link so we can credit you if we launch them.
        </p>
      </SectionCard>

      {stats === undefined ? <Skeleton className="h-[92px] rounded-xl" /> : <StatCard label="Joined with your link" value={stats.totalReferrals} />}

      <SectionCard title="Recent sign-ups" bodyClassName="p-0">
        {stats === undefined ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-10" />
          </div>
        ) : stats.referrals.length === 0 ? (
          <EmptyState icon={Users} title="No one yet" description="People who sign up with your link appear here." className="border-0" />
        ) : (
          <ul className="divide-y divide-border">
            {stats.referrals.map((r) => (
              <li key={r._id} className="flex items-center justify-between px-4 py-3 sm:px-5">
                <span className="text-sm font-medium text-foreground">{r.firstName}</span>
                <span className="text-xs text-muted-foreground">
                  Joined {fmtAgo(r.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}

export function ReferralPanel() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const stats = useQuery(api.referrals.getMyStats, isAuthenticated ? {} : "skip");
  const getOrCreate = useMutation(api.referrals.getOrCreateCode);
  const [code, setCode] = useState<string | null | undefined>(undefined);
  const requested = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || requested.current) return;
    requested.current = true;
    getOrCreate({})
      .then(setCode)
      .catch((e) => {
        toast.error(errorMessage(e));
        setCode(null);
      });
  }, [isAuthenticated, getOrCreate]);

  if (isLoading) return <Skeleton className="h-64 rounded-xl" />;
  if (!isAuthenticated) {
    return (
      <div className={cn(cardClass, "p-8 text-center")}>
        <h2 className="text-lg font-semibold text-foreground">Sign in to get your invite link</h2>
        <Button asChild className="press mt-5 h-11 gap-2">
          <Link href="/sign-in?redirect_url=/referral">
            <LogIn className="h-4 w-4" aria-hidden /> Sign in
          </Link>
        </Button>
      </div>
    );
  }
  return <ReferralView stats={stats ?? undefined} code={code ?? stats?.code ?? (code === null ? null : undefined)} />;
}
