import { Clock, IdCard, Linkedin, Phone, Star, type LucideIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface HostTrustData {
  identityVerified?: boolean;
  phoneVerified?: boolean;
  linkedinVerified?: boolean;
  /** 0..1 moving average of booking requests answered (server computed). */
  responseRate?: number;
  /** Moving average hours to respond (server computed). */
  responseTimeHours?: number;
  reviewAvg?: number | null;
  reviewCount?: number;
}

interface HostBadge {
  id: string;
  label: string;
  tooltip: string;
  icon: LucideIcon;
  tone: "verified" | "neutral";
}

/** Thresholds for earned badges. Every badge is computed from server data, never self-declared. */
export const HIGHLY_RATED = { minAvg: 4.8, minCount: 5 };
export const RESPONSIVE = { minRate: 0.9, maxHours: 24 };

export function hostBadges(d: HostTrustData): HostBadge[] {
  const out: HostBadge[] = [];
  if (d.identityVerified)
    out.push({ id: "id", label: "ID verified", tooltip: "This host's identity has been verified.", icon: IdCard, tone: "verified" });
  if (d.phoneVerified)
    out.push({ id: "phone", label: "Phone verified", tooltip: "This host's phone number has been verified.", icon: Phone, tone: "verified" });
  if (d.linkedinVerified)
    out.push({ id: "linkedin", label: "LinkedIn verified", tooltip: "This host has connected a verified LinkedIn account.", icon: Linkedin, tone: "verified" });
  if ((d.reviewAvg ?? 0) >= HIGHLY_RATED.minAvg && (d.reviewCount ?? 0) >= HIGHLY_RATED.minCount)
    out.push({
      id: "rated",
      label: "Highly rated",
      tooltip: `Average rating of ${HIGHLY_RATED.minAvg} or higher across at least ${HIGHLY_RATED.minCount} reviews.`,
      icon: Star,
      tone: "neutral",
    });
  if (
    d.responseRate !== undefined &&
    d.responseRate >= RESPONSIVE.minRate &&
    d.responseTimeHours !== undefined &&
    d.responseTimeHours <= RESPONSIVE.maxHours
  )
    out.push({
      id: "responsive",
      label: "Responsive",
      tooltip: "Answers nearly all booking requests, usually within a day.",
      icon: Clock,
      tone: "neutral",
    });
  return out;
}

/** Earned host badges with explanatory tooltips. Renders nothing when none are earned. */
export function LandlordBadges({ className, ...data }: HostTrustData & { className?: string }) {
  const badges = hostBadges(data);
  if (badges.length === 0) return null;
  return (
    <TooltipProvider delayDuration={200}>
      <ul className={cn("flex flex-wrap gap-1.5", className)} aria-label="Host badges">
        {badges.map((b, i) => (
          <li key={b.id} className="chip-in" style={{ ["--i" as string]: i }}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "inline-flex min-h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    b.tone === "verified"
                      ? "border-success/30 bg-success/10 text-foreground"
                      : "border-border bg-secondary text-secondary-foreground"
                  )}
                >
                  <b.icon className={cn("h-3.5 w-3.5", b.tone === "verified" ? "text-success" : "text-primary")} aria-hidden />
                  {b.label}
                </button>
              </TooltipTrigger>
              <TooltipContent>
                <p className="max-w-[220px] text-xs">{b.tooltip}</p>
              </TooltipContent>
            </Tooltip>
          </li>
        ))}
      </ul>
    </TooltipProvider>
  );
}

export default LandlordBadges;
